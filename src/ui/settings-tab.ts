import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type QuickCapturePlugin from "../main";
import { DEFAULT_SETTINGS } from "../settings";

export class SettingsTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: QuickCapturePlugin,
  ) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    const s = this.plugin.data.settings;
    const save = () => this.plugin.saveSettings();
    const lines = (v: string) => v.split("\n").map((l) => l.trim()).filter(Boolean);
    containerEl.empty();

    if (!this.plugin.isDesktop) {
      containerEl.createEl("p", { text: "Captures from this device are filed by your Mac. Change settings there." });
      return;
    }

    new Setting(containerEl)
      .setName("Hotkey")
      .setDesc("Works in any app while Obsidian is running. For example Alt+Space or Command+Shift+K.")
      .addText((t) => {
        t.setValue(s.hotkey);
        t.inputEl.addEventListener("change", async () => {
          const ok = await this.plugin.changeHotkey(t.getValue().trim() || DEFAULT_SETTINGS.hotkey);
          if (!ok) new Notice("That hotkey isn't available. The old one still works.");
          t.setValue(s.hotkey);
        });
      });

    new Setting(containerEl)
      .setName("Filing hints")
      .setDesc("Your own rules in plain words, such as: recipes go in Cooking, one note each.")
      .addTextArea((t) => {
        t.inputEl.rows = 6;
        t.inputEl.style.width = "100%";
        t.setValue(s.hints).onChange((v) => ((s.hints = v), save()));
      });

    new Setting(containerEl)
      .setName("Private folders")
      .setDesc("One per line. Their names and contents are never sent, and nothing is filed there unless you pick a note yourself.")
      .addTextArea((t) =>
        t.setValue(s.blockedFolders.join("\n")).onChange((v) => ((s.blockedFolders = lines(v)), save())),
      );

    new Setting(containerEl)
      .setName("Ignored folders")
      .setDesc("One per line. Old notes that should not receive new captures.")
      .addTextArea((t) =>
        t.setValue(s.ignoredFolders.join("\n")).onChange((v) => ((s.ignoredFolders = lines(v)), save())),
      );

    new Setting(containerEl)
      .setName("To-do note")
      .addText((t) =>
        t.setValue(s.todoNote).onChange((v) => ((s.todoNote = v.trim() || DEFAULT_SETTINGS.todoNote), save())),
      );

    new Setting(containerEl)
      .setName("Send dated to-dos to Apple Reminders")
      .addToggle((t) => t.setValue(s.useReminders).onChange((v) => ((s.useReminders = v), save())));

    new Setting(containerEl)
      .setName("Add dates")
      .setDesc("As a property on new notes, and a comment after added lines that is hidden in reading view.")
      .addToggle((t) => t.setValue(s.addDates).onChange((v) => ((s.addDates = v), save())));

    new Setting(containerEl)
      .setName("Model")
      .addText((t) =>
        t.setValue(s.model).onChange((v) => ((s.model = v.trim() || DEFAULT_SETTINGS.model), save())),
      );

    new Setting(containerEl)
      .setName("Command-line tool path")
      .setDesc("Leave empty to find it automatically.")
      .addText((t) => t.setValue(s.binary).onChange((v) => ((s.binary = v.trim()), save())));

    new Setting(containerEl).setName("Recently filed").setHeading();
    const recent = this.plugin.data.log.filter((e) => !e.undone).slice(-15).reverse();
    if (recent.length === 0) containerEl.createEl("p", { text: "Nothing yet." });
    for (const entry of recent) {
      new Setting(containerEl)
        .setName(entry.text.slice(0, 120))
        .setDesc(`${entry.path.replace(/\.md$/, "")}, ${entry.at.replace("T", " ")}`)
        .addButton((b) => b.setButtonText("Move").onClick(() => this.plugin.moveEntry(entry, () => this.display())))
        .addButton((b) =>
          b.setButtonText("Undo").onClick(async () => {
            await this.plugin.undoEntry(entry);
            this.display();
          }),
        );
    }
  }
}
