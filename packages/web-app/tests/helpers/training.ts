import { screen } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import type { TrainingCategoryId } from "../../src/data/trainingCategories";

type User = ReturnType<typeof userEvent.setup>;

/** Open a session slot of the selected day and pick what to improve. */
export async function openSlot(
  user: User,
  slot: number,
  category: TrainingCategoryId,
): Promise<void> {
  await user.click(screen.getByTestId(`train-slot-${slot}`));
  await user.click(screen.getByTestId(`train-category-${category}`));
}

/** Slot → category → exercise (→ target) in one go. */
export async function pickSession(
  user: User,
  slot: number,
  category: TrainingCategoryId,
  type: string,
  target?: string,
): Promise<void> {
  await openSlot(user, slot, category);
  await user.click(screen.getByTestId(`session-${type}`));
  if (target) await user.click(screen.getByTestId(target));
}

export async function confirmTraining(user: User): Promise<void> {
  await user.click(screen.getByTestId("confirm-training"));
  await user.click(screen.getByTestId("confirm-training-accept"));
}
