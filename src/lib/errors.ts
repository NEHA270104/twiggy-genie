// A refusal the user/agent should see (guardrail, validation, not found).
export class AppError extends Error {
  constructor(public code: string, message: string, public status = 400) {
    super(message);
  }
}
