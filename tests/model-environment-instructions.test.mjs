import test from "node:test";
import assert from "node:assert/strict";
import { modelEnvironmentInstructions } from "../src/chat-service.mjs";

test("model environment instructions preserve workspace routing and describe native web text output", () => {
  const workspace = "C:\\synthetic-room\\workspace";
  const text = modelEnvironmentInstructions(workspace);
  assert.ok(text.startsWith(`当前工作区：${workspace}。`));
  assert.match(text, /明确设置 workdir/);
  assert.match(text, /历史原话里的环境目录只描述当时所在的位置/);
  assert.match(text, /tools\.web__run/);
  assert.match(text, /若是字符串，直接用 text\(result\)/);
  assert.match(text, /返回对象时按实际结构读取/);
  assert.match(text, /不把空白输出直接判断/);
});
