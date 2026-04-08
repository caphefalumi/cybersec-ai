export const openapiSpec = {
  openapi: "3.0.0",
  info: {
    title: "Cybersecurity Worker API",
    version: "1.0.0",
    description: "Cloudflare Worker serving the Cybersecurity Web Application",
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/health": {
      get: {
        summary: "Health Check",
        tags: ["System"],
        responses: {
          "200": {
            description: "Successful response",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    status: { type: "string" },
                    service: { type: "string" },
                    version: { type: "string" },
                    timestamp: { type: "string" },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/auth/google": {
      post: {
        summary: "Exchange Google OAuth Token",
        tags: ["Auth"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  token: { type: "string" },
                },
                required: ["token"],
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Successful login",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean" },
                    user: { type: "object" },
                    token: { type: "string" },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/profile/avatar": {
      post: {
        summary: "Upload User Avatar",
        tags: ["Profile"],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                properties: {
                  avatar: { type: "string", format: "binary" },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Avatar uploaded successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean" },
                    avatarUrl: { type: "string" },
                    key: { type: "string" },
                  },
                },
              },
            },
          },
        },
      },
      delete: {
        summary: "Delete User Avatar",
        tags: ["Profile"],
        responses: {
          "200": {
            description: "Avatar deleted successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean" },
                    deleted: { type: "number" },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/profile/avatar/{filename}": {
      get: {
        summary: "Get User Avatar",
        tags: ["Profile"],
        parameters: [{ name: "filename", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": {
            description: "Avatar image data",
            content: {
              "image/*": {},
            },
          },
        },
      },
    },
    "/api/predictions": {
      get: {
        summary: "Get Predictions History",
        tags: ["Predictions"],
        parameters: [
          { name: "page", in: "query", schema: { type: "integer" } },
          { name: "limit", in: "query", schema: { type: "integer" } },
          { name: "input_type", in: "query", schema: { type: "string" } },
          { name: "start_date", in: "query", schema: { type: "string" } },
          { name: "end_date", in: "query", schema: { type: "string" } },
        ],
        responses: {
          "200": {
            description: "Array of predictions",
            content: {
              "application/json": {
                schema: { type: "array", items: { type: "object" } },
              },
            },
          },
        },
      },
      post: {
        summary: "Create a Prediction Record",
        tags: ["Predictions"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  timestamp: { type: "string" },
                  input_type: { type: "string" },
                  model_used: { type: "string" },
                  result_summary: { type: "object" },
                  metadata: { type: "object" },
                  confidence_avg: { type: "number" },
                  uncertain_count: { type: "number" },
                },
                required: ["id", "input_type", "model_used", "result_summary"],
              },
            },
          },
        },
        responses: {
          "201": { description: "Prediction created" },
          "200": { description: "Prediction already exists" },
        },
      },
      delete: {
        summary: "Clear All Prediction History",
        tags: ["Predictions"],
        responses: {
          "200": {
            description: "History cleared",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean" },
                    deleted: { type: "number" },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/predictions/{id}": {
      get: {
        summary: "Get a Specific Prediction",
        tags: ["Predictions"],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": {
            description: "Prediction details",
            content: {
              "application/json": {
                schema: { type: "object" },
              },
            },
          },
        },
      },
      delete: {
        summary: "Delete a Specific Prediction",
        tags: ["Predictions"],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "204": { description: "Deleted successfully" },
        },
      },
    },
  },
};
