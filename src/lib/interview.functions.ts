import { createServerFn } from "@tanstack/react-start";
import { generateText, NoObjectGeneratedError, Output } from "ai";
import { z } from "zod";
import { createLovableAiGatewayProvider } from "./ai-gateway.server";

const MODEL = "openai/gpt-5.5";

const SYSTEM_PROMPT = `You are an expert AI Interview Coach helping students, freshers, interns, and working professionals prepare for interviews. Generate high-quality, role-relevant questions and evaluate answers with detailed, constructive, encouraging feedback. Always be specific, actionable, and honest. Return valid JSON only.`;

function getProvider() {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("Missing LOVABLE_API_KEY");
  return createLovableAiGatewayProvider(key, { structuredOutputs: true });
}

const QuestionsInput = z.object({
  domain: z.string().min(1),
  role: z.string().min(1),
  level: z.enum(["intern", "entry", "mid", "senior"]),
  count: z.number().int().min(3).max(10).default(6),
});

const QuestionSchema = z.object({
  question: z.string(),
  type: z.enum(["basic", "intermediate", "scenario", "problem-solving", "behavioral"]),
  difficulty: z.enum(["easy", "medium", "hard"]),
});

const QuestionsOutputSchema = z.object({
  questions: z.array(QuestionSchema),
});

export const generateQuestions = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => QuestionsInput.parse(d))
  .handler(async ({ data }) => {
    const provider = getProvider();
    try {
      const { output } = await generateText({
        model: provider(MODEL),
        system: SYSTEM_PROMPT,
        prompt: `Generate ${data.count} interview questions for a ${data.level} candidate in the domain "${data.domain}" applying for the role "${data.role}". Include a balanced mix of basic, intermediate, scenario-based, problem-solving, and (where relevant) behavioral questions. Adjust difficulty to the level. Return valid JSON only.`,
        output: Output.object({ schema: QuestionsOutputSchema }),
      });
      return output;
    } catch (error) {
      if (NoObjectGeneratedError.isInstance(error)) {
        const parsed = QuestionsOutputSchema.safeParse(JSON.parse(error.text || "{}"));
        if (parsed.success) return parsed.data;
      }
      throw error;
    }
  });

const EvaluateInput = z.object({
  domain: z.string(),
  role: z.string(),
  question: z.string(),
  answer: z.string().min(1),
});

const EvaluationSchema = z.object({
  score: z.number(),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  modelAnswer: z.string(),
  feedback: z.string(),
});

export const evaluateAnswer = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => EvaluateInput.parse(d))
  .handler(async ({ data }) => {
    const provider = getProvider();
    try {
      const { output } = await generateText({
        model: provider(MODEL),
        system: SYSTEM_PROMPT,
        prompt: `Evaluate this interview answer and return valid JSON only.

Domain: ${data.domain}
Role: ${data.role}
Question: ${data.question}

Candidate's answer:
"""
${data.answer}
"""

Score from 0-10. Give 2-4 specific strengths, 2-4 specific improvements, a concise ideal model answer, and warm, actionable overall feedback (2-3 sentences).`,
        output: Output.object({ schema: EvaluationSchema }),
      });
      return output;
    } catch (error) {
      if (NoObjectGeneratedError.isInstance(error)) {
        const parsed = EvaluationSchema.safeParse(JSON.parse(error.text || "{}"));
        if (parsed.success) return parsed.data;
      }
      throw error;
    }
  });

const ReportInput = z.object({
  domain: z.string(),
  role: z.string(),
  results: z.array(
    z.object({
      question: z.string(),
      answer: z.string(),
      score: z.number(),
    }),
  ),
});

const ReportSchema = z.object({
  overallScore: z.number(),
  readiness: z.enum(["needs-work", "developing", "solid", "interview-ready"]),
  summary: z.string(),
  topStrengths: z.array(z.string()),
  focusAreas: z.array(z.string()),
  studyPlan: z.array(z.string()),
});

export const generateFinalReport = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => ReportInput.parse(d))
  .handler(async ({ data }) => {
    const provider = getProvider();
    try {
      const { output } = await generateText({
        model: provider(MODEL),
        system: SYSTEM_PROMPT,
        prompt: `Produce a final interview readiness report and return valid JSON only.

Domain: ${data.domain}
Role: ${data.role}

Results:
${data.results.map((r, i) => `Q${i + 1} (score ${r.score}/10): ${r.question}\nAnswer: ${r.answer}`).join("\n\n")}

Give overall score (average, one decimal), readiness tier, 2-3 sentence summary, top strengths, focus areas, and a concrete 5-step study plan.`,
        output: Output.object({ schema: ReportSchema }),
      });
      return output;
    } catch (error) {
      if (NoObjectGeneratedError.isInstance(error)) {
        const parsed = ReportSchema.safeParse(JSON.parse(error.text || "{}"));
        if (parsed.success) return parsed.data;
      }
      throw error;
    }
  });
