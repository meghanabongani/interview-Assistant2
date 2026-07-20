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
  hintUsed: z.boolean().optional(),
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
${data.hintUsed ? "Note: The candidate used a hint before answering. Consider this in your feedback but do not penalize heavily." : ""}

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

const HintInput = z.object({
  domain: z.string(),
  role: z.string(),
  question: z.string(),
});

const HintSchema = z.object({
  hint: z.string(),
});

export const getHint = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => HintInput.parse(d))
  .handler(async ({ data }) => {
    const provider = getProvider();
    try {
      const { output } = await generateText({
        model: provider(MODEL),
        system: SYSTEM_PROMPT,
        prompt: `Provide a short hint (1-2 sentences) that nudges the candidate toward answering the question without revealing the full answer. Return valid JSON only.

Domain: ${data.domain}
Role: ${data.role}
Question: ${data.question}`,
        output: Output.object({ schema: HintSchema }),
      });
      return output;
    } catch (error) {
      if (NoObjectGeneratedError.isInstance(error)) {
        const parsed = HintSchema.safeParse(JSON.parse(error.text || "{}"));
        if (parsed.success) return parsed.data;
      }
      throw error;
    }
  });

const SkipInput = z.object({
  domain: z.string(),
  role: z.string(),
  question: z.string(),
});

const SkipSchema = z.object({
  idealAnswer: z.string(),
  explanation: z.string(),
  learningTips: z.array(z.string()),
  feedback: z.string(),
});

export const explainSkipped = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => SkipInput.parse(d))
  .handler(async ({ data }) => {
    const provider = getProvider();
    try {
      const { output } = await generateText({
        model: provider(MODEL),
        system: SYSTEM_PROMPT,
        prompt: `The candidate chose "I Don't Know" for this question. Do NOT penalize them — this is a learning moment. Return valid JSON only.

Domain: ${data.domain}
Role: ${data.role}
Question: ${data.question}

Provide:
- idealAnswer: a clear, well-structured ideal answer
- explanation: a friendly, plain-language explanation of the underlying concept
- learningTips: 2-3 concrete, encouraging tips to help them answer similar questions next time
- feedback: a warm, encouraging 1-2 sentence note that reframes not-knowing as an opportunity to learn`,
        output: Output.object({ schema: SkipSchema }),
      });
      return output;
    } catch (error) {
      if (NoObjectGeneratedError.isInstance(error)) {
        const parsed = SkipSchema.safeParse(JSON.parse(error.text || "{}"));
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
      status: z.enum(["answered", "skipped", "hint-used"]),
    }),
  ),
});

const ReportSchema = z.object({
  overallScore: z.number(),
  readiness: z.enum(["needs-work", "developing", "solid", "interview-ready"]),
  summary: z.string(),
  topStrengths: z.array(z.string()),
  focusAreas: z.array(z.string()),
  topicsToImprove: z.array(z.string()),
  recommendations: z.array(z.string()),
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
${data.results.map((r, i) => `Q${i + 1} [${r.status}] (score ${r.score}/10): ${r.question}\nAnswer: ${r.answer || "(no answer — skipped)"}`).join("\n\n")}

Give:
- overallScore: average of answered/hint-used scores only, one decimal. Skipped questions do NOT count as zero.
- readiness tier
- 2-3 sentence summary
- topStrengths
- focusAreas
- topicsToImprove: derived from skipped questions and weakly answered ones
- recommendations: personalized, actionable recommendations
- studyPlan: concrete 5-step study plan`,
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
