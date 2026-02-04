export const categorizerResponseSchema = {
  $id: "https://ufyf.local/schemas/categorizer-response.json",
  type: "object",
  additionalProperties: false,
  required: ["results"],
  properties: {
    results: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "category", "confidence", "reason"],
        properties: {
          id: { type: "string", minLength: 1 },
          category: {
            type: "string",
            enum: [
              "Housing",
              "Utilities",
              "Subscriptions",
              "Groceries",
              "Dining",
              "Coffee",
              "Transportation",
              "Travel",
              "Health",
              "Shopping",
              "Debt",
              "Investing",
              "Taxes",
              "Fees",
              "Gifts",
              "Other",
            ],
          },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          reason: { type: "string", minLength: 1, maxLength: 80 },
        },
      },
    },
  },
} as const;

export const coachResponseSchema = {
  $id: "https://ufyf.local/schemas/coach-response.json",
  type: "object",
  additionalProperties: false,
  required: ["actions"],
  properties: {
    actions: {
      type: "array",
      minItems: 3,
      maxItems: 12,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "impact_estimate_monthly", "reason", "steps"],
        properties: {
          title: { type: "string", minLength: 4, maxLength: 80 },
          impact_estimate_monthly: {
            type: "number",
            minimum: 0,
            maximum: 20000,
          },
          reason: { type: "string", minLength: 6, maxLength: 140 },
          steps: {
            type: "array",
            minItems: 3,
            maxItems: 6,
            items: { type: "string", minLength: 4, maxLength: 120 },
          },
        },
      },
    },
  },
} as const;
