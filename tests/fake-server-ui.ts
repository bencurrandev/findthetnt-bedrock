/** Stand-in menus that press the buttons a test has lined up. */
export const presses: (number | undefined)[] = [];
export const shown: string[] = [];

class FakeForm {
  private name = "";
  title(text: string) {
    this.name = text;
    return this;
  }
  body() {
    return this;
  }
  button() {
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
    return { selection: presses.shift() };
  }
}
export class ActionFormData extends FakeForm {}
export class MessageFormData extends FakeForm {}
