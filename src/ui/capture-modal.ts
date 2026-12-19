import { App, Modal, Notice, Setting } from "obsidian";
import { looksSecret } from "../core/privacy";

/** Capture inside Obsidian. This is the one used on a phone. */
export class CaptureModal extends Modal {
  private text = "";

  constructor(
    app: App,
    private save: (text: string) => Promise<void>,
  ) {
    super(app);
    this.setTitle("Quick capture");
  }

  onOpen(): void {
    const input = this.contentEl.createEl("textarea", {
      attr: { rows: "5", placeholder: "A thought, link or to-do", "aria-label": "Capture" },
    });
    input.style.width = "100%";
    input.style.resize = "none";
    const warning = this.contentEl.createEl("p");
    warning.hide();
    let confirmed = false;

    const submit = async () => {
      if (!this.text.trim()) return;
      if (looksSecret(this.text) && !confirmed) {
        confirmed = true;
        warning.setText("This looks like a password or key. It won't be filed automatically. Tap Save again to keep it as a waiting capture.");
        warning.show();
        return;
      }
      await this.save(this.text);
      this.close();
      new Notice("Saved. It will be filed by your Mac.");
    };

    input.addEventListener("input", () => {
      this.text = input.value;
      confirmed = false;
      warning.hide();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit();
    });
    new Setting(this.contentEl).addButton((b) => b.setButtonText("Save").setCta().onClick(submit));
    window.setTimeout(() => input.focus(), 50);
  }
}
