/** Stand-in menus that press the buttons a test has lined up. */
export const presses: (number | number[] | undefined)[] = [];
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

/** The choices already picked on the newest form with dropdowns. */
export let defaults: number[] = [];
/** Pressing the button without changing anything keeps the defaults. */
export const SUBMIT = -1;
export class ModalFormData extends FakeForm {
  private picked: number[] = [];
  dropdown(_label: string, _items: string[], options: { defaultValueIndex: number }) {
    this.picked.push(options.defaultValueIndex);
    return this;
  }
  submitButton() {
    return this;
  }
  async show() {
    const { selection } = await super.show();
    defaults = this.picked;
    const formValues = selection === SUBMIT ? this.picked : selection;
    return { selection: undefined, formValues };
  }
}
