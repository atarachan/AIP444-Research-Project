# Local & On-Device AI Benchmark (DeepSeek-R1 Quantization Study)

This repository contains the TypeScript benchmarking suite and prompt dataset used to evaluate `deepseek-r1:8b-0528-qwen3` across multiple quantization levels (`q4_K_M`, `q8_0`, and `fp16`) and consumer hardware architectures.

The script measures **Tokens per Second (tok/s)**, **Time to First Token (TTFT)**, **Total Generation Time**, and saves full model responses for objective accuracy grading.

---

## 1. Prerequisites

Before running the tests, make sure you have the following installed:
* **Node.js (v18 or newer):** Verify with `node -v`.
* **Ollama:** Download and install from [ollama.com/download](https://ollama.com/download).
  * **Windows:** Run `OllamaSetup.exe`. (NVIDIA users: ensure GPU drivers are up to date for CUDA acceleration.)
  * **macOS:** Open the downloaded installer, drag **Ollama** to your `Applications` folder, launch it once, and allow it to install the `ollama` CLI tool.
  * Verify installation in a terminal with `ollama -v`.

---

## 2. Project Setup

1. **Clone the repository and install dependencies (if you have this locally you can ignore this step):**
   ```bash
   git clone <YOUR_GITHUB_REPO_URL>
   cd <YOUR_REPO_FOLDER>
   npm install

2. **Pull the required models:**
    (Note: Ollama stores models globally on your system, not inside this repo folder, so they will not be pushed to GitHub.)

    Run on ALL machines:

    ```bash
    ollama pull deepseek-r1:8b-0528-qwen3-q4_K_M
    ollama pull deepseek-r1:8b-0528-qwen3-q8_0
    ```
    Run **ONLY** on machines with >16 GB RAM (skip on 16 GB laptops like the M3 MacBook Air):

    ```bash
    ollama pull deepseek-r1:8b-0528-qwen3-fp16
    ```

3. **Check `MODELS` in `benchmark.ts`:**

    If your machine has 16 GB of RAM, open `benchmark.ts` and comment out the `fp16` line in the `MODELS` array so the script only runs `q4_K_M` and `q8_0`.

    Do not modify `prompts.json` or the decoding options (`temperature: 0.6`, `seed: 42`, `num_ctx: 8192`, `num_predict: 4096`) so all team results remain scientifically comparable.

## 3. Testing Procedure

### Before You Start
    - Plug your laptop into power to prevent battery-saver CPU/GPU throttling.

    - Close heavy background applications (especially browsers with many tabs, IDEs, or games) to free up as much RAM/VRAM as possible.

    - Make sure Ollama is running in the background (check your system tray on Windows or menu bar on macOS).

### Run the Benchmark
Run the script and pass a descriptive label for your machine as an argument (no spaces):

```bash
# CHANGE THESE NAMES TO MATCH YOUR HARDWARE. LOOK AT 'testResults' folder for examples.

# Example for macOS teammate:
npx tsx benchmark.ts MacBookAir-M3-16GB

# Example for Windows teammate:
npx tsx benchmark.ts Win11-RTX4070
```

Expected runtime: ~5–15 minutes per model depending on hardware and quantization.

### Record the GPU/CPU Memory Split (Important!)
While each model is actively generating responses, open a second terminal window and run:

```Bash
ollama ps
```

Write down (or screenshot) the `SIZE` and `PROCESSOR` columns (for example, `100% GPU` vs. `70%/30% GPU/CPU`) for each quantization level. We need these numbers to explain memory offloading bottlenecks in the report.

## 4. Submitting Your Results
When the script finishes, it will generate two files in the project folder:

- `results_<Machine-Label>.csv (performance metrics)`

- `outputs_<Machine-Label>.json` (full text responses for accuracy grading)

Commit and push only your result files (avoid pushing changes to `benchmark.ts` if you commented out `fp16`):

### IDEALLY ADD YOUR FILES TO THE `testResults` folder under your hardware

Share your ollama ps GPU/CPU split notes in our group chat along with your exact hardware specs (CPU, GPU, RAM/VRAM, OS).