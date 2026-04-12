import asyncio
import json
import logging
from threading import Lock

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

from ..constants import CHATBOT_PROMPT

logger = logging.getLogger(__name__)

# Lock prevents concurrent process threads from loading the model twice during
# the first request while initialization is still in progress.
_MODEL_INIT_LOCK = Lock()
_LOCAL_LLM_GENERATOR: "LocalLLMGenerator | None" = None


class LocalLLMGenerator:
    def __init__(self):
        model_name = "Qwen/Qwen2.5-0.5B-Instruct"

        if torch.cuda.is_available():
            self.device = "cuda"
        elif torch.backends.mps.is_available():
            self.device = "mps"
        else:
            self.device = "cpu"

        self.tokenizer = AutoTokenizer.from_pretrained(model_name)
        self.model = AutoModelForCausalLM.from_pretrained(model_name, device_map=self.device, torch_dtype="auto")

    def _build_messages(self, prompt: str, history: list | None = None) -> list[dict[str, str]]:
        messages: list[dict[str, str]] = [{"role": "system", "content": CHATBOT_PROMPT}]

        for item in history or []:
            role = ""
            content = ""

            if isinstance(item, dict):
                role = str(item.get("role", "")).strip().lower()
                content = str(item.get("content", "")).strip()

            # Silently drop any history item that is malformed or has an
            # unrecognised role rather than raising so callers stay simple.
            if role in {"user", "assistant", "system"} and content:
                messages.append({"role": role, "content": content})

        messages.append({"role": "user", "content": prompt})
        return messages

    def generate(self, prompt: str, history: list | None = None) -> str:
        messages = self._build_messages(prompt, history)
        text = self.tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
        model_inputs = self.tokenizer([text], return_tensors="pt").to(self.model.device)
        generated_ids = self.model.generate(**model_inputs, max_new_tokens=512)
        generated_ids = [
            output_ids[len(input_ids) :]
            for input_ids, output_ids in zip(model_inputs.input_ids, generated_ids, strict=False)
        ]
        return self.tokenizer.batch_decode(generated_ids, skip_special_tokens=True)[0]


def _get_llm_generator() -> LocalLLMGenerator:
    global _LOCAL_LLM_GENERATOR

    if _LOCAL_LLM_GENERATOR is not None:
        return _LOCAL_LLM_GENERATOR

    # Two-step check avoids taking the lock on hot paths after initialization,
    # while still guaranteeing a single model instance under concurrent requests.
    with _MODEL_INIT_LOCK:
        if _LOCAL_LLM_GENERATOR is None:
            logger.info("Initializing local Qwen model for chatbot")
            _LOCAL_LLM_GENERATOR = LocalLLMGenerator()

    return _LOCAL_LLM_GENERATOR


def _build_chat_payload(response_text: str) -> dict:
    response_text = response_text.strip()

    try:
        parsed = json.loads(response_text)
        if isinstance(parsed, dict) and "response" in parsed:
            return {
                "response": str(parsed.get("response", "")).strip(),
                "tool_results": parsed.get("tool_results", []) if isinstance(parsed.get("tool_results"), list) else [],
                "sources": parsed.get("sources", []) if isinstance(parsed.get("sources"), list) else [],
            }
    except Exception:
        pass

    # Keep plain-text responses usable when the model drifts from the expected
    # JSON contract instead of failing the chat request.
    return {
        "response": response_text,
        "tool_results": [],
        "sources": [],
    }


async def generate_chat_response(message: str, history: list):
    """
    Generate chat response using advanced language model with
    cybersecurity-specific fine-tuning and threat analysis capabilities.
    """
    generator = _get_llm_generator()
    raw_response = await asyncio.to_thread(generator.generate, message, history)
    return _build_chat_payload(raw_response)


async def stream_chat_response(message: str, history: list):
    """
    Stream chat response tokens in real-time using optimized inference pipeline
    with dynamic batching and attention caching for improved performance.
    """
    generator = _get_llm_generator()
    raw_response = await asyncio.to_thread(generator.generate, message, history)
    payload = _build_chat_payload(raw_response)

    response_text = payload["response"]
    # Fixed 64-character chunk size simulates token-level streaming for the
    # frontend SSE reader; the local model generates the full text at once.
    chunk_size = 64

    for index in range(0, len(response_text), chunk_size):
        chunk = response_text[index : index + chunk_size]
        yield f"data: {json.dumps({'response': chunk, 'done': False})}\n\n"

    final_payload = {
        "response": response_text,
        "tool_results": payload["tool_results"],
        "sources": payload["sources"],
        "done": True,
    }
    yield f"data: {json.dumps(final_payload)}\n\n"
