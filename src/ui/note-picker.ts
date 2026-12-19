import { App, prepareFuzzySearch, SuggestModal } from "obsidian";
import { cleanPath } from "../core/check";

interface Choice {
  path: string;
  isNew: boolean;
}

/** Pick any note, or type a name to make a new one. */
export class NotePicker extends SuggestModal<Choice> {
  constructor(
    app: App,
    private onPick: (path: string) => void,
    private initial = "",
  ) {
    super(app);
    this.setPlaceholder("Choose a note, or type a new name such as Ideas/Camping");
  }

  onOpen(): void {
    void super.onOpen();
    if (this.initial) {
      this.inputEl.value = this.initial.replace(/\.md$/, "");
      this.inputEl.dispatchEvent(new Event("input"));
      this.inputEl.select();
    }
  }

  getSuggestions(query: string): Choice[] {
    const files = this.app.vault.getMarkdownFiles().sort((a, b) => b.stat.mtime - a.stat.mtime);
    if (!query.trim()) return files.slice(0, 50).map((f) => ({ path: f.path, isNew: false }));
    const search = prepareFuzzySearch(query);
    const matches = files
      .map((f) => ({ path: f.path, score: search(f.path.replace(/\.md$/, ""))?.score }))
      .filter((m): m is { path: string; score: number } => m.score !== undefined)
      .sort((a, b) => b.score - a.score)
      .slice(0, 50)
      .map((m) => ({ path: m.path, isNew: false }));
    const path = cleanPath(query);
    const exists = path && files.some((f) => f.path.toLowerCase() === path.toLowerCase());
    return path && !exists ? [...matches, { path, isNew: true }] : matches;
  }

  renderSuggestion(choice: Choice, el: HTMLElement): void {
    el.setText((choice.isNew ? "Create new note: " : "") + choice.path.replace(/\.md$/, ""));
  }

  onChooseSuggestion(choice: Choice): void {
    this.onPick(choice.path);
  }
}
