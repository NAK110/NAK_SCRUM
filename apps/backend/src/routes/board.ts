import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { BoardController } from "../controllers";

export function createBoardRouter(board: BoardController) {
  const router = Router();

  router.get(apiContract.showBoard.path, board.show);
  router.post(apiContract.moveWorkItem.path, board.move);

  return router;
}
