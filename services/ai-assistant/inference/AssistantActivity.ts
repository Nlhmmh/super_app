type Activity = "generation" | "model";

export function createAssistantActivity() {
  let current: Activity | null = null;

  return {
    acquire(activity: Activity): () => void {
      if (current === "generation") {
        throw new Error(
          activity === "model"
            ? "Stop the current response before switching models."
            : "Wait for the current response to finish.",
        );
      }
      if (current === "model")
        throw new Error("Another model is already being loaded.");

      current = activity;
      let held = true;
      return () => {
        if (!held) return;
        held = false;
        current = null;
      };
    },
    isBusy: () => current !== null,
  };
}

export type AssistantActivity = ReturnType<typeof createAssistantActivity>;
