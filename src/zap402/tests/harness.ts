type TestFn = () => void | Promise<void>;

const registry: { name: string; fn: TestFn }[] = [];

export function test(name: string, fn: TestFn): void {
  registry.push({ name, fn });
}

export async function runAll(): Promise<void> {
  let passed = 0;
  const failures: string[] = [];
  for (const t of registry) {
    try {
      await t.fn();
      passed += 1;
      process.stdout.write(`ok   ${t.name}\n`);
    } catch (err) {
      failures.push(t.name);
      const detail = err instanceof Error ? err.stack ?? err.message : String(err);
      process.stdout.write(`FAIL ${t.name}\n     ${detail}\n`);
    }
  }
  process.stdout.write(`\n${passed}/${registry.length} passed\n`);
  if (failures.length > 0) {
    process.exitCode = 1;
  }
}
