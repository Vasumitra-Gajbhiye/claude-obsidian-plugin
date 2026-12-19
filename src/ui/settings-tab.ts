import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import { pageName } from "../core/page";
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

    this.showPages();
    this.showVoice();

    new Setting(containerEl).setName("Recently filed").setHeading();
    const recent = this.plugin.data.log.filter((e) => !e.undone).slice(-15).reverse();
    if (recent.length === 0) containerEl.createEl("p", { text: "Nothing yet." });
    for (const entry of recent) {
      new Setting(containerEl)
        .setName((entry.text || pageName(entry.page)).slice(0, 120))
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

  private showPages(): void {
    const { containerEl } = this;
    const s = this.plugin.data.settings;
    const save = () => this.plugin.saveSettings();
    const lines = (v: string) => v.split("\n").map((l) => l.trim()).filter(Boolean);
    new Setting(containerEl).setName("The page you're looking at").setHeading();

    new Setting(containerEl)
      .setName("Bring the page along")
      .setDesc("When you open the box over Chrome or Safari, the page's title and link are shown under the text, and filed with it unless you remove them. Private windows are never read. With this off, nothing is read.")
      .addToggle((t) => t.setValue(s.readPages).onChange((v) => ((s.readPages = v), save())));

    const { remote } = require("../desktop/windows") as typeof import("../desktop/windows");
    const allowed = remote().systemPreferences.isTrustedAccessibilityClient(false);
    const access = new Setting(containerEl)
      .setName("Selected text, and Safari")
      .setDesc(
        allowed
          ? "Allowed. You can take this back in System Settings, Privacy & Security, Accessibility."
          : "These need the Accessibility permission, which lets Obsidian and all its plugins control this Mac. Links from Chrome work without it.",
      );
    if (!allowed) {
      access.addButton((b) => b.setButtonText("Allow").onClick(() => remote().systemPreferences.isTrustedAccessibilityClient(true)));
    }

    new Setting(containerEl)
      .setName("Blocked sites")
      .setDesc("One per line. Nothing is read from these or their subdomains, so bank.com also covers www.bank.com. Add your own bank here.")
      .addTextArea((t) => {
        t.inputEl.rows = 6;
        t.setValue(s.blockedSites.join("\n")).onChange((v) => ((s.blockedSites = lines(v)), save()));
      });

    new Setting(containerEl)
      .setName("Blocked apps")
      .setDesc("One per line. Only Chrome and Safari are ever read, so add one of them here to leave it out.")
      .addTextArea((t) => t.setValue(s.blockedApps.join("\n")).onChange((v) => ((s.blockedApps = lines(v)), save())));

    new Setting(containerEl)
      .setName("Look up titles of pasted links")
      .setDesc("When you paste a link on its own, this Mac asks that site for the page's title. No cookies are sent.")
      .addToggle((t) => t.setValue(s.fetchTitles).onChange((v) => ((s.fetchTitles = v), save())));
  }

  private showVoice(): void {
    const { containerEl } = this;
    const s = this.plugin.data.settings;
    const save = () => this.plugin.saveSettings();
    const model = require("../desktop/speech-model") as typeof import("../desktop/speech-model");
    new Setting(containerEl).setName("Voice").setHeading();

    new Setting(containerEl)
      .setName("Hold the hotkey to talk")
      .setDesc("Let go to file what you said. Speech is turned into text on this Mac, and recordings never leave it. The hotkey must include Option, Command, Control or Shift.")
      .addToggle((t) =>
        t.setValue(s.voice).onChange((v) => {
          s.voice = v;
          if (!v) this.plugin.voice?.destroy();
          return save();
        }),
      );

    const speech = new Setting(containerEl).setName("Speech model");
    if (!model.hasHelper()) {
      speech.setDesc("The speech program isn't installed. The README says how to build it.");
    } else if (this.downloading) {
      speech.setDesc("Starting the download");
      this.downloadStatus = speech;
      speech.addButton((b) => b.setButtonText("Stop").onClick(() => this.downloading?.abort()));
    } else if (model.hasModel()) {
      speech.setDesc(`Parakeet Unified by NVIDIA, CC BY 4.0. Uses ${megabytes(model.MODEL_SIZE)} of disk space.`);
      speech.addButton((b) =>
        b.setButtonText("Delete").onClick(() => {
          this.plugin.voice?.destroy();
          model.deleteModel();
          this.display();
        }),
      );
    } else {
      speech.setDesc(
        `Voice needs a one-time download of ${megabytes(model.MODEL_SIZE)} from huggingface.co: Parakeet Unified by NVIDIA, CC BY 4.0.`,
      );
      speech.addButton((b) => b.setButtonText("Download").setCta().onClick(() => void this.download()));
    }

    const kept = this.plugin.voice?.kept().length ?? 0;
    if (kept > 0) {
      new Setting(containerEl)
        .setName(`${kept} ${kept === 1 ? "recording" : "recordings"} waiting`)
        .setDesc("These couldn't be turned into text.")
        .addButton((b) =>
          b.setButtonText("Try again").onClick(async () => {
            await this.plugin.voice?.retry();
            this.display();
          }),
        );
    }

    new Setting(containerEl)
      .setName("Microphone")
      .setDesc("Names appear once Obsidian has been allowed to use the microphone.")
      .addDropdown(async (d) => {
        d.addOption("", "Same as the Mac").setValue(s.microphone);
        const devices = await navigator.mediaDevices.enumerateDevices();
        for (const m of devices.filter((m) => m.kind === "audioinput" && m.label && m.deviceId !== "default")) {
          d.addOption(m.deviceId, m.label);
        }
        d.setValue(s.microphone).onChange((v) => ((s.microphone = v), save()));
      });

    new Setting(containerEl)
      .setName("Minutes before unloading")
      .setDesc("The speech model leaves memory after this long without use, and loads again when you next hold the hotkey.")
      .addText((t) =>
        t.setValue(String(s.idleMinutes)).onChange((v) => {
          const minutes = Number(v);
          if (minutes >= 1) s.idleMinutes = minutes;
          return save();
        }),
      );
  }

  private downloading: AbortController | null = null;
  private downloadStatus: Setting | null = null;

  private async download(): Promise<void> {
    const { downloadModel } = require("../desktop/speech-model") as typeof import("../desktop/speech-model");
    const stop = (this.downloading = new AbortController());
    this.display();
    try {
      await downloadModel((done) => this.downloadStatus?.setDesc(`Downloading, ${Math.floor(done * 100)}%`), stop.signal);
      new Notice("Voice is ready. Hold the hotkey and talk.");
    } catch (e) {
      console.error("Quick Capture Filing:", e);
      if (!stop.signal.aborted) new Notice("The speech model couldn't be downloaded. Check your connection and try again.");
    }
    this.downloading = null;
    this.display();
  }
}

const megabytes = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;
