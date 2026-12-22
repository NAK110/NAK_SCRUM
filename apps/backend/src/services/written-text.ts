import { writtenTextMaxLength } from "@nak/shared";

// * The trimmed text, or null when it is empty or too long.
export const trimmedText = (text: string) => {
  const trimmed = text.trim();
  return trimmed.length > 0 && trimmed.length <= writtenTextMaxLength ? trimmed : null;
};
