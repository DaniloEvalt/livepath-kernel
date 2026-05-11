import clsx from "clsx";
import { CheckCircleIcon, XCircleIcon, ClockIcon } from "@heroicons/react/24/solid";

interface PipelineStep {
  label: string;
  key: string;
}

const STEPS: PipelineStep[] = [
  { label: "Fila", key: "queued" },
  { label: "Build", key: "building" },
  { label: "Validação", key: "validating" },
  { label: "Concluído", key: "success" },
];

const VALIDATION_STEPS: PipelineStep[] = [
  { label: "Smoke", key: "smoke_pass" },
  { label: "Funcional", key: "functional_pass" },
  { label: "Stress", key: "stress_pass" },
  { label: "Completo", key: "all_pass" },
];

function stepStatus(currentStep: string, step: PipelineStep, allSteps: PipelineStep[]) {
  if (currentStep === "failed") return "failed";
  const currentIdx = allSteps.findIndex((s) => s.key === currentStep);
  const stepIdx = allSteps.findIndex((s) => s.key === step.key);
  if (stepIdx < currentIdx) return "done";
  if (stepIdx === currentIdx) return "active";
  return "pending";
}

function StepIcon({ status }: { status: string }) {
  if (status === "done") return <CheckCircleIcon className="h-6 w-6 text-green-500" />;
  if (status === "active") return <ClockIcon className="h-6 w-6 text-brand-500 animate-pulse" />;
  if (status === "failed") return <XCircleIcon className="h-6 w-6 text-red-500" />;
  return <div className="h-6 w-6 rounded-full border-2 border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800" />;
}

function Pipeline({ steps, current }: { steps: PipelineStep[]; current: string }) {
  return (
    <div className="flex items-center gap-2">
      {steps.map((step, i) => {
        const s = stepStatus(current, step, steps);
        return (
          <div key={step.key} className="flex items-center gap-2">
            <div className="flex flex-col items-center gap-1">
              <StepIcon status={s} />
              <span
                className={clsx(
                  "text-xs font-medium",
                  s === "done" && "text-green-700 dark:text-green-400",
                  s === "active" && "text-brand-700 dark:text-brand-400",
                  s === "failed" && "text-red-700 dark:text-red-400",
                  s === "pending" && "text-gray-400 dark:text-gray-500"
                )}
              >
                {step.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className={clsx("h-0.5 w-8 mt-[-16px]", s === "done" ? "bg-green-400" : "bg-gray-200 dark:bg-gray-700")} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export function BuildPipeline({ status }: { status: string }) {
  return <Pipeline steps={STEPS} current={status} />;
}

export function ValidationPipeline({ status }: { status: string }) {
  return <Pipeline steps={VALIDATION_STEPS} current={status} />;
}
