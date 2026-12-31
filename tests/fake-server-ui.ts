/** Stand-in menus that press the buttons a test has lined up. */
export const presses: (number | undefined)[] = [];
export const shown: string[] = [];
/** The buttons on the newest menu. */
export let buttons: string[] = [];

class FakeForm {
  private name = "";
  private labels: string[] = [];
  title(text: string) {
    this.name = text;
    return this;
  }
  body() {
    return this;
  }
  button(label: string) {
    this.labels.push(label);
    return this;
  }
  button1() {
    return this;
  }
  button2() {
    return this;
  }
  async show() {
    shown.push(this.name);
    buttons = this.labels;
    return { selection: presses.shift() };
  }
}
export class ActionFormData extends FakeForm {}
export class MessageFormData extends FakeForm {}
