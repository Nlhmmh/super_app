export async function stopAndWaitForReply(
  stop: () => Promise<void>,
  replyCompletion: Promise<void> | null,
): Promise<void> {
  await stop();
  await replyCompletion;
}
