import { pageOf } from "../core/capture-file";
import { pageName } from "../core/page";
import { App, Modal, Setting } from "obsidian";
import type { Filer, Question } from "../filer";
import { NotePicker } from "./note-picker";

const noteName = (path: string) => path.replace(/\.md$/, "");

/** Captures that need a decision before they can be filed. */
export class QuestionsModal extends Modal {
  constructor(
    app: App,
    private filer: Filer,
    private answer: (q: Question, path: string) => Promise<void>,
    private onChange: () => void,
  ) {
    super(app);
  }

  onOpen(): void {
    void this.draw();
  }

  private async draw(): Promise<void> {
    const questions = await this.filer.questions();
    this.setTitle("Captures waiting for you");
    this.contentEl.empty();
    this.onChange();
    if (questions.length === 0) {
      this.contentEl.createEl("p", { text: "Nothing is waiting." });
      return;
    }
    for (const q of questions) {
      const text = q.status === "private" ? "Hidden, because it may be a password or key" : q.text || pageName(pageOf(q));
      const row = new Setting(this.contentEl).setName(text.slice(0, 200)).setDesc(q.reason ?? "");
      const suggested = q.suggested;
      if (suggested) {
        const exists = this.app.vault.getFileByPath(suggested);
        row.addButton((b) =>
          b
            .setButtonText(`${exists ? "Add to" : "Create"} ${noteName(suggested)}`)
            .setCta()
            .onClick(() => this.settle(() => this.answer(q, suggested))),
        );
      }
      row.addButton((b) =>
        b
          .setButtonText("Choose a note")
          .onClick(() => new NotePicker(this.app, (p) => this.settle(() => this.answer(q, p))).open()),
      );
      row.addButton((b) => b.setButtonText("Discard").onClick(() => this.settle(() => this.filer.discard(q))));
    }
  }

  private async settle(act: () => Promise<void>): Promise<void> {
    await act();
    await this.draw();
  }
}
