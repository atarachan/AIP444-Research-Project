import fs from "fs";
import os from "os";

interface PromptItem {
  id: string;
  category: string;
  prompt: string;
}

interface BenchmarkResult {
  machine: string;
  model: string;
  promptId: string;
  ttftMs: number;
  tokensPerSec: number;
  promptEvalTokensPerSec: number;
  generatedTokens: number;
  totalDurationSec: number;
  loadDurationSec: number;
}

// Change this label on each teammate's machine (e.g., "Win11-RTX4070" or "MacBookAir-M3-16GB")
const MACHINE_NAME = process.argv[2] || os.hostname();

// Models to test (comment out fp16 on the 16GB MacBook Air)
const MODELS = [
  "deepseek-r1:8b-0528-qwen3-q4_K_M",
  "deepseek-r1:8b-0528-qwen3-q8_0",
  "deepseek-r1:8b-0528-qwen3-fp16",
];

const OLLAMA_URL = "http://localhost:11434/api/generate";

async function runSinglePrompt(model: string, prompt: string) {
  const startTime = performance.now();
  let ttftMs: number | null = null;
  let fullResponse = "";
  let fullThinking = "";
  let chunkCount = 0;
  let finalStats: any = null;

  const response = await fetch(OLLAMA_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      prompt,
      stream: true,
      options: {
        temperature: 0.6, // Prevents DeepSeek-R1 infinite thinking loops
        seed: 42,         // Keeps outputs reproducible across machines
        num_ctx: 8192,    // Locked context window for fair memory comparison
        num_predict: 4096 // Caps runaway thinking so prompts never hang
      },
    }),
  });

  if (!response.ok || !response.body) {
    throw new Error(`Ollama API error: ${response.statusText}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processLine = (line: string) => {
    if (!line.trim()) return;
    const chunk = JSON.parse(line);

    if (ttftMs === null && (chunk.response || chunk.thinking)) {
      ttftMs = performance.now() - startTime;
    }

    if (chunk.thinking) {
      fullThinking += chunk.thinking;
      chunkCount++;
    }
    if (chunk.response) {
      fullResponse += chunk.response;
      chunkCount++;
    }
    if (chunk.done) {
      finalStats = chunk;
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      processLine(line);
    }
  }

  // Flush any remaining data in the buffer after the stream closes
  if (buffer.trim()) {
    processLine(buffer);
  }

  const totalSec = (performance.now() - startTime) / 1000;
  const evalCount = finalStats?.eval_count ?? chunkCount;
  const evalDurationSec = finalStats?.eval_duration
    ? finalStats.eval_duration / 1e9
    : totalSec;
  const promptEvalCount = finalStats?.prompt_eval_count ?? 0;
  const promptEvalDurationSec = (finalStats?.prompt_eval_duration ?? 1) / 1e9;

  return {
    fullResponse: fullResponse || `[ONLY THINKING - HIT LIMIT]\n${fullThinking}`,
    ttftMs: Number((ttftMs ?? 0).toFixed(2)),
    tokensPerSec: Number((evalCount / Math.max(evalDurationSec, 0.001)).toFixed(2)),
    promptEvalTokensPerSec: Number((promptEvalCount / Math.max(promptEvalDurationSec, 0.001)).toFixed(2)),
    generatedTokens: evalCount,
    totalDurationSec: Number((finalStats?.total_duration ? finalStats.total_duration / 1e9 : totalSec).toFixed(2)),
    loadDurationSec: Number(((finalStats?.load_duration ?? 0) / 1e9).toFixed(2)),
  };
}

async function main() {
  const prompts: PromptItem[] = JSON.parse(fs.readFileSync("prompts.json", "utf-8"));
  const results: BenchmarkResult[] = [];
  const rawOutputs: Record<string, Record<string, string>> = {};

  for (const model of MODELS) {
    console.log(`\n=== Testing Model: ${model} ===`);
    rawOutputs[model] = {};

    // Warm-up run so model load time doesn't skew the first prompt's TTFT
    console.log("Warming up model...");
    try {
      await runSinglePrompt(model, "Say hello.");
    } catch (err) {
      console.error(`Skipping ${model} (failed to load):`, err);
      continue;
    }

    for (const item of prompts) {
      console.log(`Running prompt: ${item.id}...`);
      const stats = await runSinglePrompt(model, item.prompt);

      rawOutputs[model][item.id] = stats.fullResponse;
      results.push({
        machine: MACHINE_NAME,
        model,
        promptId: item.id,
        ttftMs: stats.ttftMs,
        tokensPerSec: stats.tokensPerSec,
        promptEvalTokensPerSec: stats.promptEvalTokensPerSec,
        generatedTokens: stats.generatedTokens,
        totalDurationSec: stats.totalDurationSec,
        loadDurationSec: stats.loadDurationSec,
      });

      console.log(
        `  -> ${stats.tokensPerSec} tok/s | TTFT: ${stats.ttftMs} ms | Tokens: ${stats.generatedTokens}`
      );
    }
  }

  // Save CSV for charts/tables
  const csvHeader =
    "machine,model,promptId,ttftMs,tokensPerSec,promptEvalTokensPerSec,generatedTokens,totalDurationSec,loadDurationSec\n";
  const csvRows = results
    .map(
      (r) =>
        `${r.machine},${r.model},${r.promptId},${r.ttftMs},${r.tokensPerSec},${r.promptEvalTokensPerSec},${r.generatedTokens},${r.totalDurationSec},${r.loadDurationSec}`
    )
    .join("\n");

  const csvFile = `results_${MACHINE_NAME}.csv`;
  const jsonFile = `outputs_${MACHINE_NAME}.json`;

  fs.writeFileSync(csvFile, csvHeader + csvRows);
  fs.writeFileSync(jsonFile, JSON.stringify(rawOutputs, null, 2));

  console.log(`\nDone! Saved metrics to ${csvFile} and full answers to ${jsonFile}`);
}

main();