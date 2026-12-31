# Tuner.ai

**Tuner.ai** is a local-first Windows LLM fine-tuning platform that ingests PDF, DOCX, TXT, and Markdown documents, extracts grounded Knowledge Units into verified Chat JSONL, trains 4-bit QLoRA adapters in the background, and serves an adapter-pinned local chat workspace with zero cloud leakage.

- **Website:** https://tuner-ai.netlify.app
- **Repository:** https://github.com/Sriramkannan1/Tuner.ai
- **Organization:** [LogiVault AI](https://logivault-ai.netlify.app/)

## Tech Stack
`Python` · `FastAPI` · `React` · `TypeScript` · `Vite` · `PyWebView` · `PyInstaller` · `SQLite` · `PyTorch` · `PEFT` · `bitsandbytes` · `QLoRA`

## Repository Layout
```text
Tuner.AI/
├── app/
│   ├── backend/          # FastAPI engine, 7-stage dataset pipeline, QLoRA trainer, requirements.txt
│   ├── frontend/         # React 18 + TypeScript + Vite desktop UI
│   └── desktop/          # PyWebView launcher (launcher.py), installer (installer.py), icon
├── website/              # Netlify landing & download site (tuner-ai.netlify.app)
├── build/                # PyInstaller .spec files
├── ui-ref/               # UI design references
├── Tuner.ai_Master_Plan.md
├── setup.ps1             # One-step setup & rebuild script for fresh clones or updates
└── README.md
```

## Quick Setup in a New Folder (Pull & Run)

1. **Clone the repository:**
   ```powershell
   git clone https://github.com/Sriramkannan1/Tuner.ai.git
   cd Tuner.ai
   ```
2. **Run the automated setup script** (creates `.venv`, installs Python dependencies, builds `app/frontend/dist` and `website/dist`):
   ```powershell
   .\setup.ps1
   ```
3. **Launch the Tuner.ai desktop application:**
   ```powershell
   .\.venv\Scripts\python.exe app\desktop\launcher.py
   ```

## Updating an Existing Clone
```powershell
git pull origin main
.\setup.ps1
```
Your local projects, SQLite databases, and downloaded models inside `projects/`, `app-data/`, and `runtime/` are git-ignored so `git pull` preserves all training progress and local data.
