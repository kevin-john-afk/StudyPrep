const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const path = require("node:path");

const source = readFileSync(path.join(__dirname, "..", "src", "screens", "MyMaterials.js"), "utf8");
const fieldStart = source.indexOf("function Field({");
const fieldEnd = source.indexOf("\nfunction Header", fieldStart);
assert.notEqual(fieldStart, -1, "Field component should exist");
assert.notEqual(fieldEnd, -1, "Field component should end before Header");
const fieldSource = source.slice(fieldStart, fieldEnd);
const signature = fieldSource.slice(0, fieldSource.indexOf(") {"));

test("Field declares and forwards keyboard submission props to TextInput", () => {
  for (const prop of ["onSubmitEditing", "returnKeyType", "blurOnSubmit"]) {
    assert.match(signature, new RegExp(`\\b${prop}\\b`), `${prop} must be defined in Field props`);
    assert.match(
      fieldSource,
      new RegExp(`${prop}=\\{${prop}\\}`),
      `${prop} must be forwarded to ThemedTextInput`,
    );
  }
});
