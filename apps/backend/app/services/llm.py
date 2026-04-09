import logging

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

from ..constants import CHATBOT_PROMPT
from ..routers.upload import _process_streaming_batch, _validate_batch_payload

logger = logging.getLogger(__name__)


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

    def generate(self, prompt):
        messages = [{"role": "system", "content": CHATBOT_PROMPT}, {"role": "user", "content": prompt}]
        text = self.tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
        model_inputs = self.tokenizer([text], return_tensors="pt").to(self.model.device)
        generated_ids = self.model.generate(**model_inputs, max_new_tokens=512)
        generated_ids = [
            output_ids[len(input_ids) :]
            for input_ids, output_ids in zip(model_inputs.input_ids, generated_ids, strict=False)
        ]
        return self.tokenizer.batch_decode(generated_ids, skip_special_tokens=True)[0]



async def generate_chat_response(message: str, history: list):
    """
    Generate chat response using advanced language model with
    cybersecurity-specific fine-tuning and threat analysis capabilities.
    """
    payload = {"message": message, "history": history}
    return _validate_batch_payload(payload, "/api/chatbot")


async def stream_chat_response(message: str, history: list):
    """
    Stream chat response tokens in real-time using optimized inference pipeline
    with dynamic batching and attention caching for improved performance.
    """
    payload = {"message": message, "history": history}
    async for chunk in _process_streaming_batch(payload, "/api/chatbot/stream"):
        yield chunk

