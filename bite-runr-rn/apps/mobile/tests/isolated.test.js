import { expect, test } from "bun:test";

// These replace React Native and whole component modules. Bun shares module
// mocks between files, so each one runs in its own process.
test.each(["push-notifications", "split-sign-in"])("%s", async (name) => {
  const run = Bun.spawn(
    [process.execPath, "test", `./tests/isolated/${name}.js`],
    { cwd: `${import.meta.dir}/..`, stdout: "pipe", stderr: "pipe" },
  );
  const [output, code] = await Promise.all([
    new Response(run.stderr).text(),
    run.exited,
  ]);
  if (code !== 0) console.error(output);
  expect(code).toBe(0);
});
