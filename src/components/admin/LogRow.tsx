import { cn } from "../../lib/utils";
import { formatLogTime } from "./format";

export function LogRow(props: {
  level: string;
  stage?: string;
  message: string;
  timestamp?: string;
}) {
  return (
    <div class="flex gap-2">
      <span class="shrink-0 text-zinc-500">
        {formatLogTime(props.timestamp)}
      </span>
      {props.stage && (
        <span class="shrink-0 text-cyan-400">[{props.stage}]</span>
      )}
      <span
        class={cn(
          props.level === "error" && "text-red-400",
          props.level === "warn" && "text-yellow-300",
          props.level === "success" && "text-green-400",
          props.level === "debug" && "text-zinc-400",
          props.level === "stderr" && "text-orange-300",
          ["info", "stdout"].includes(props.level) && "text-zinc-100",
        )}
      >
        {props.message}
      </span>
    </div>
  );
}
