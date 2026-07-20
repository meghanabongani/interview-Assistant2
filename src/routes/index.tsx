import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  generateQuestions,
  evaluateAnswer,
  generateFinalReport,
} from "@/lib/interview.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Sparkles, ArrowRight, Brain, MessageSquareText, Target, Loader2,
  RotateCcw, TrendingUp, CheckCircle2, AlertCircle, Trophy,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  component: InterviewApp,
});

type Level = "intern" | "entry" | "mid" | "senior";
type Question = { question: string; type: string; difficulty: string };
type Evaluation = {
  score: number;
  strengths: string[];
  improvements: string[];
  modelAnswer: string;
  feedback: string;
};
type Report = {
  overallScore: number;
  readiness: "needs-work" | "developing" | "solid" | "interview-ready";
  summary: string;
  topStrengths: string[];
  focusAreas: string[];
  studyPlan: string[];
};

type Stage = "setup" | "session" | "report";

const DOMAINS = [
  "Artificial Intelligence", "Machine Learning", "Data Science", "Web Development",
  "Java", "Python", "Cybersecurity", "Cloud Computing", "DevOps", "Mobile Development",
  "HR", "Marketing", "Finance", "Product Management",
];

const LEVEL_LABEL: Record<Level, string> = {
  intern: "Intern / Fresher",
  entry: "Entry-level",
  mid: "Mid-level",
  senior: "Senior",
};

function InterviewApp() {
  const genQuestions = useServerFn(generateQuestions);
  const evalAnswer = useServerFn(evaluateAnswer);
  const genReport = useServerFn(generateFinalReport);

  const [stage, setStage] = useState<Stage>("setup");
  const [domain, setDomain] = useState("Machine Learning");
  const [role, setRole] = useState("");
  const [level, setLevel] = useState<Level>("intern");
  const [count, setCount] = useState(6);

  const [questions, setQuestions] = useState<Question[]>([]);
  const [idx, setIdx] = useState(0);
  const [answer, setAnswer] = useState("");
  const [evaluations, setEvaluations] = useState<(Evaluation | null)[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [report, setReport] = useState<Report | null>(null);

  const [loading, setLoading] = useState(false);
  const [evaluating, setEvaluating] = useState(false);

  async function start() {
    if (!role.trim()) { toast.error("Enter a role"); return; }
    setLoading(true);
    try {
      const res = await genQuestions({ data: { domain, role, level, count } });
      setQuestions(res.questions);
      setEvaluations(new Array(res.questions.length).fill(null));
      setAnswers(new Array(res.questions.length).fill(""));
      setIdx(0);
      setAnswer("");
      setStage("session");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to generate");
    } finally { setLoading(false); }
  }

  async function submitAnswer() {
    if (!answer.trim()) { toast.error("Write an answer first"); return; }
    setEvaluating(true);
    try {
      const q = questions[idx];
      const res = await evalAnswer({ data: { domain, role, question: q.question, answer } });
      const nextEvals = [...evaluations]; nextEvals[idx] = res;
      const nextAns = [...answers]; nextAns[idx] = answer;
      setEvaluations(nextEvals); setAnswers(nextAns);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Evaluation failed");
    } finally { setEvaluating(false); }
  }

  async function nextQuestion() {
    if (idx < questions.length - 1) {
      setIdx(idx + 1);
      setAnswer("");
    } else {
      setLoading(true);
      try {
        const results = questions.map((q, i) => ({
          question: q.question,
          answer: answers[i] || "",
          score: evaluations[i]?.score ?? 0,
        }));
        const r = await genReport({ data: { domain, role, results } });
        setReport(r);
        setStage("report");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Report failed");
      } finally { setLoading(false); }
    }
  }

  function reset() {
    setStage("setup"); setQuestions([]); setEvaluations([]); setAnswers([]);
    setReport(null); setIdx(0); setAnswer("");
  }

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-4xl px-4 pb-24 pt-8 md:pt-12">
        {stage === "setup" && (
          <SetupView
            domain={domain} setDomain={setDomain}
            role={role} setRole={setRole}
            level={level} setLevel={setLevel}
            count={count} setCount={setCount}
            onStart={start} loading={loading}
          />
        )}
        {stage === "session" && (
          <SessionView
            questions={questions} idx={idx}
            answer={answer} setAnswer={setAnswer}
            evaluation={evaluations[idx]}
            onSubmit={submitAnswer} onNext={nextQuestion}
            evaluating={evaluating} finishing={loading}
          />
        )}
        {stage === "report" && report && (
          <ReportView report={report} onReset={reset} />
        )}
      </main>
    </div>
  );
}

function Header() {
  return (
    <header className="border-b border-border/60 backdrop-blur-sm">
      <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="font-display text-xl leading-none">Prepr</div>
            <div className="text-[11px] uppercase tracking-widest text-muted-foreground">
              AI Interview Coach
            </div>
          </div>
        </div>
        <Badge variant="outline" className="hidden gap-1.5 border-gold/40 bg-gold/10 text-foreground md:inline-flex">
          <Brain className="h-3.5 w-3.5" /> Powered by Lovable AI
        </Badge>
      </div>
    </header>
  );
}

function SetupView(props: {
  domain: string; setDomain: (v: string) => void;
  role: string; setRole: (v: string) => void;
  level: Level; setLevel: (v: Level) => void;
  count: number; setCount: (v: number) => void;
  onStart: () => void; loading: boolean;
}) {
  return (
    <div className="space-y-10">
      <section className="pt-6 text-center md:pt-10">
        <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1 text-xs font-medium text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-success" /> Ready when you are
        </p>
        <h1 className="font-display text-5xl leading-[1.05] md:text-7xl">
          Nail your next <em className="text-primary">interview</em>.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-base text-muted-foreground md:text-lg">
          Get tailored questions for your role, answer them, and receive honest,
          specific feedback — like practicing with a coach who knows the field.
        </p>
      </section>

      <Card className="border-border/70 shadow-[var(--shadow-elev)]">
        <CardHeader>
          <CardTitle className="font-display text-2xl font-normal">Set up your session</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Domain</Label>
              <Select value={props.domain} onValueChange={props.setDomain}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DOMAINS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Experience level</Label>
              <Select value={props.level} onValueChange={(v) => props.setLevel(v as Level)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(LEVEL_LABEL) as Level[]).map((l) => (
                    <SelectItem key={l} value={l}>{LEVEL_LABEL[l]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Role you're targeting</Label>
            <Input
              placeholder="e.g. AIML Intern, Data Analyst, Python Developer"
              value={props.role}
              onChange={(e) => props.setRole(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Number of questions: <span className="text-muted-foreground">{props.count}</span></Label>
            <input
              type="range" min={3} max={10} value={props.count}
              onChange={(e) => props.setCount(Number(e.target.value))}
              className="w-full accent-[color:var(--gold)]"
            />
          </div>
          <Button
            size="lg" onClick={props.onStart} disabled={props.loading}
            className="mt-2 w-full bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {props.loading ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Generating your questions…</>
            ) : (
              <>Start mock interview <ArrowRight className="ml-2 h-4 w-4" /></>
            )}
          </Button>
        </CardContent>
      </Card>

      <section className="grid gap-4 md:grid-cols-3">
        <Feature icon={<Target className="h-5 w-5" />} title="Role-tailored"
          body="Questions calibrated to your domain, role, and level." />
        <Feature icon={<MessageSquareText className="h-5 w-5" />} title="Real feedback"
          body="Scored answers with strengths, gaps, and model responses." />
        <Feature icon={<TrendingUp className="h-5 w-5" />} title="Readiness report"
          body="A study plan and readiness rating at the end of each session." />
      </section>
    </div>
  );
}

function Feature({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="rounded-xl border border-border/70 bg-card/60 p-5">
      <div className="mb-3 inline-grid h-9 w-9 place-items-center rounded-md bg-accent text-accent-foreground">{icon}</div>
      <div className="font-medium">{title}</div>
      <div className="mt-1 text-sm text-muted-foreground">{body}</div>
    </div>
  );
}

function SessionView(props: {
  questions: Question[]; idx: number;
  answer: string; setAnswer: (v: string) => void;
  evaluation: Evaluation | null;
  onSubmit: () => void; onNext: () => void;
  evaluating: boolean; finishing: boolean;
}) {
  const { questions, idx, evaluation } = props;
  const q = questions[idx];
  const progress = ((idx + (evaluation ? 1 : 0)) / questions.length) * 100;
  const isLast = idx === questions.length - 1;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Question <span className="font-medium text-foreground">{idx + 1}</span> of {questions.length}
          </span>
          <div className="flex gap-2">
            <Badge variant="secondary" className="capitalize">{q.type.replace("-", " ")}</Badge>
            <Badge variant="outline" className="capitalize border-gold/50">{q.difficulty}</Badge>
          </div>
        </div>
        <Progress value={progress} className="h-1.5" />
      </div>

      <Card className="border-border/70 shadow-[var(--shadow-elev)]">
        <CardHeader>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">The question</div>
          <CardTitle className="font-display text-2xl font-normal leading-snug md:text-3xl">
            {q.question}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder="Type your answer here. Think out loud — structure, examples, trade-offs."
            value={props.answer}
            onChange={(e) => props.setAnswer(e.target.value)}
            className="min-h-[180px] resize-y text-base"
            disabled={!!evaluation || props.evaluating}
          />
          {!evaluation && (
            <Button
              onClick={props.onSubmit} disabled={props.evaluating}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {props.evaluating ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Evaluating…</>
              ) : ("Submit answer")}
            </Button>
          )}
        </CardContent>
      </Card>

      {evaluation && (
        <EvalCard evaluation={evaluation} onNext={props.onNext} isLast={isLast} finishing={props.finishing} />
      )}
    </div>
  );
}

function EvalCard({ evaluation, onNext, isLast, finishing }: {
  evaluation: Evaluation; onNext: () => void; isLast: boolean; finishing: boolean;
}) {
  const scoreColor =
    evaluation.score >= 8 ? "text-success" :
    evaluation.score >= 5 ? "text-gold" : "text-destructive";

  return (
    <Card className="border-border/70">
      <CardHeader className="flex flex-row items-start justify-between space-y-0">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Feedback</div>
          <CardTitle className="font-display text-2xl font-normal">Your coach's take</CardTitle>
        </div>
        <div className="text-right">
          <div className={`font-display text-5xl leading-none ${scoreColor}`}>
            {evaluation.score.toFixed(1)}
          </div>
          <div className="text-xs text-muted-foreground">/ 10</div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="prose prose-sm max-w-none text-foreground [&_p]:my-0">
          <ReactMarkdown>{evaluation.feedback}</ReactMarkdown>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <FbList icon={<CheckCircle2 className="h-4 w-4 text-success" />} title="Strengths" items={evaluation.strengths} />
          <FbList icon={<AlertCircle className="h-4 w-4 text-gold" />} title="Improve" items={evaluation.improvements} />
        </div>

        <details className="group rounded-lg border border-border bg-muted/40 p-4">
          <summary className="cursor-pointer select-none text-sm font-medium">
            See a strong sample answer
          </summary>
          <div className="prose prose-sm mt-3 max-w-none text-foreground">
            <ReactMarkdown>{evaluation.modelAnswer}</ReactMarkdown>
          </div>
        </details>

        <Button
          onClick={onNext} disabled={finishing}
          className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {finishing ? (
            <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Preparing report…</>
          ) : isLast ? (
            <>Finish & see report <Trophy className="ml-2 h-4 w-4" /></>
          ) : (
            <>Next question <ArrowRight className="ml-2 h-4 w-4" /></>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}

function FbList({ icon, title, items }: { icon: React.ReactNode; title: string; items: string[] }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="mb-2 flex items-center gap-2 text-sm font-medium">{icon} {title}</div>
      <ul className="space-y-1.5 text-sm text-muted-foreground">
        {items.map((it, i) => <li key={i} className="leading-snug">• {it}</li>)}
      </ul>
    </div>
  );
}

function ReportView({ report, onReset }: { report: Report; onReset: () => void }) {
  const readinessLabel = {
    "needs-work": "Needs work",
    "developing": "Developing",
    "solid": "Solid",
    "interview-ready": "Interview-ready",
  }[report.readiness];

  const readinessColor = {
    "needs-work": "bg-destructive/10 text-destructive border-destructive/30",
    "developing": "bg-gold/15 text-foreground border-gold/40",
    "solid": "bg-success/10 text-success border-success/30",
    "interview-ready": "bg-success/15 text-success border-success/40",
  }[report.readiness];

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden border-border/70 shadow-[var(--shadow-elev)]">
        <div className="bg-primary p-8 text-primary-foreground md:p-10">
          <div className="text-xs uppercase tracking-widest opacity-70">Session complete</div>
          <h2 className="font-display text-4xl leading-tight md:text-5xl">Your readiness report</h2>
          <div className="mt-6 flex flex-wrap items-end gap-6">
            <div>
              <div className="text-xs uppercase tracking-widest opacity-70">Overall</div>
              <div className="font-display text-7xl leading-none text-[color:var(--gold)]">
                {report.overallScore.toFixed(1)}
              </div>
              <div className="text-sm opacity-70">out of 10</div>
            </div>
            <div className={`rounded-full border px-4 py-1.5 text-sm ${readinessColor}`}>
              {readinessLabel}
            </div>
          </div>
        </div>
        <CardContent className="space-y-6 pt-6">
          <p className="text-base leading-relaxed">{report.summary}</p>
          <div className="grid gap-4 md:grid-cols-2">
            <FbList icon={<CheckCircle2 className="h-4 w-4 text-success" />} title="Top strengths" items={report.topStrengths} />
            <FbList icon={<Target className="h-4 w-4 text-gold" />} title="Focus areas" items={report.focusAreas} />
          </div>
          <div className="rounded-lg border border-border bg-accent/40 p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-medium">
              <TrendingUp className="h-4 w-4" /> Your study plan
            </div>
            <ol className="space-y-2 text-sm">
              {report.studyPlan.map((s, i) => (
                <li key={i} className="flex gap-3">
                  <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-primary text-xs font-medium text-primary-foreground">{i + 1}</span>
                  <span className="pt-0.5 leading-snug">{s}</span>
                </li>
              ))}
            </ol>
          </div>
          <Button onClick={onReset} variant="outline" className="w-full">
            <RotateCcw className="mr-2 h-4 w-4" /> Start a new session
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
