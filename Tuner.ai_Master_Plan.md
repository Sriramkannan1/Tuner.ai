# Tuner.ai --- Product Master Plan

**Document type:** Editable product, UX, architecture, and
implementation specification\
**Status:** Core planning document --- living specification\
**Product:** Tuner.ai\
**Primary goal:** Make local LLM fine-tuning understandable and
approachable for non-technical users, while keeping the training
workflow transparent, hardware-aware, and reliable.

------------------------------------------------------------------------

## 1. Product vision

Tuner.ai is a **local-first desktop-style web application** that helps a
user prepare documents, create a clean training dataset, fine-tune a
supported language model on their own machine, test the result, and
export or run the fine-tuned model.

The user should not need to understand machine-learning terminology to
complete the main workflow. Tuner.ai should explain decisions in plain
language, recommend a safe configuration based on the computer, and
clearly communicate what is happening.

### Product promise

> Add your documents. Review what Tuner.ai learned from them. Check that
> your computer is ready. Train, test, and use your own model ---
> locally.

### Product principles

1.  **Local-first:** Documents, datasets, model files, and training
    should remain on the user's machine by default.
2.  **User-centred:** Use plain language and progressive disclosure.
    Advanced settings are optional.
3.  **Honest capability reporting:** Never imply that a model can be
    trained on hardware that cannot support it.
4.  **Visible before execution:** Users can inspect and approve the
    generated JSONL dataset before training.
5.  **Recoverable workflows:** Save projects, preserve logs, support
    pause/cancel where technically safe, and explain failures.
6.  **Minimal interface:** A compact workspace, not a multi-page
    marketing website.
7.  **Reproducible training:** Store the model source, dataset version,
    configuration, and run metadata.
8.  **Privacy by default:** No document upload to a cloud service unless
    the user explicitly chooses an optional remote feature.

------------------------------------------------------------------------

## 2. Important technical definition and feasibility boundaries

Tuner.ai must distinguish between three different models:

### 2.1 Built-in helper model

The application may include or offer a small, approximately 4 GB-class
local model to help with document cleanup, extraction, chunking,
question-answer generation, and dataset review. This is a **preparation
assistant**, not automatically the model being fine-tuned.

-   Treat 4 GB as a target model-file or memory class, not a guarantee
    that every computer can run it.
-   The helper model must be replaceable and downloadable from a trusted
    model catalogue.
-   Its role must be visible in the UI: "Dataset assistant".
-   It must not silently send user documents to an external API.

### 2.2 Fine-tuning base model

The user selects the model they actually want to adapt. Tuner.ai should
initially support a curated list of models with known licences,
architectures, context limits, and tested training recipes.

-   Prefer parameter-efficient fine-tuning (LoRA / QLoRA) for consumer
    hardware.
-   Do not promise that every model available online can be fine-tuned.
-   Model download, training compatibility, and inference compatibility
    are separate checks.
-   Show a clear compatibility status before downloading or training.

### 2.3 Exported and runtime model

The normal workflow should be:

1.  Load a supported Hugging Face-compatible base model.
2.  Fine-tune using a supported LoRA/QLoRA recipe.
3.  Save the adapter and training metadata.
4.  Optionally merge the adapter into the base model when supported.
5.  Convert/export to GGUF using a compatible conversion and
    quantization workflow.
6.  Validate the exported file by loading it in the local inference
    runtime.

**Important:** GGUF is primarily an inference format. Do not design the
first release around directly fine-tuning arbitrary GGUF files. Keep the
original model and adapter as the training artefacts; produce GGUF as a
validated export when the model architecture and conversion tools
support it.

CPU-only training can be supported as a constrained mode, but it may be
extremely slow and is not suitable for every model. Tuner.ai must
recommend smaller models, conservative settings, or inference-only mode
when training is not practical.

------------------------------------------------------------------------

## 3. Target users and primary use cases

### Primary users

-   Students and independent developers experimenting with local models.
-   Professionals who want to adapt a model to their own documents.
-   Small teams that need a private, local model workflow.
-   Users who are not familiar with Python, CUDA, datasets, or training
    configuration.

### Main use cases

-   Turn PDF, DOCX, TXT, Markdown, and other supported documents into a
    reviewable training dataset.
-   Fine-tune a supported model with an automatically selected
    configuration.
-   Run a local hardware readiness check before training.
-   Monitor training progress and estimated completion time.
-   Test the trained model in a built-in chat workspace.
-   Export a validated GGUF model for use in compatible local runtimes.

------------------------------------------------------------------------

## 4. Scope and release strategy

### MVP --- must work reliably

-   Local project creation and persistence.
-   Document import for PDF, DOCX, TXT, and Markdown.
-   Text extraction with page/document traceability.
-   Dataset generation and JSONL validation.
-   Visual dataset preview and editing/removal of individual records.
-   Curated model catalogue and model download with checksum
    verification.
-   Hardware and runtime readiness check.
-   GPU detection and CUDA availability check where applicable.
-   Automatic training profile recommendation.
-   LoRA/QLoRA fine-tuning for a small, explicitly tested model set.
-   Training progress, logs, elapsed time, and estimated remaining time
    when estimable.
-   Cancellation and safe recovery behaviour.
-   Adapter saving, model testing, and supported GGUF export.
-   Local inference/chat with the fine-tuned model.
-   Export location and file integrity verification.

### Later releases

-   More architectures and training recipes.
-   Additional document formats, OCR, and multilingual extraction
    improvements.
-   Dataset augmentation with user approval.
-   Evaluation sets and before/after comparisons.
-   Multiple adapters and project versioning.
-   Advanced training controls for experienced users.
-   Optional team workflows and remote compute integrations, clearly
    separated from local mode.

### Explicit non-goals for the MVP

-   Guaranteeing that every model from every model hub can be
    fine-tuned.
-   Training large foundation models from scratch.
-   Promising fast CPU-only fine-tuning.
-   Treating document retrieval (RAG) as equivalent to fine-tuning.
-   Uploading user documents to a server by default.
-   Claiming an ETA is exact when training speed is not yet known.

------------------------------------------------------------------------

## 5. Core user journey

Keep the main journey inside one compact workspace with a small number
of clear stages.

### Stage A --- Home / Projects

The home screen should show:

-   Tuner.ai identity and a compact navigation rail.
-   "Create project" as the primary action.
-   Recent projects with status, selected model, and last activity.
-   Local environment status: Ready, Needs attention, or Not checked.
-   A short privacy indicator: "Your files stay on this device" when
    local mode is active.

Avoid a large dashboard full of charts or technical metrics.

### Stage B --- Add documents

User actions:

1.  Create or open a project.
2.  Drag and drop files or browse.
3.  Show accepted formats and file-size limits before import.
4.  Display file names, sizes, extraction status, and any warnings.
5.  Let users remove or retry individual files.

Document processing:

-   Detect file type and validate file integrity.
-   Extract text while preserving source filename and page/section
    metadata where possible.
-   Detect empty, scanned, encrypted, duplicate, or unsupported files.
-   Use OCR only when available and clearly indicate that OCR was used.
-   Normalize whitespace and remove extraction artefacts without
    silently changing meaning.
-   Never silently discard a source document.

### Stage C --- Prepare and review dataset

Tuner.ai should generate structured training examples from the imported
material. The generation method must be selectable internally by the
product but presented simply to the user.

Possible dataset styles:

-   **Question and answer:** A question grounded in the source and an
    answer.
-   **Instruction and response:** A task instruction with a
    source-grounded response.
-   **Conversation:** A user/assistant exchange for chat-style models.
-   **Completion:** A text continuation example, only where the chosen
    training recipe supports it.

The user should see a plain-language explanation of the selected style.

#### JSONL requirements

-   One valid JSON object per line.
-   UTF-8 encoding.
-   No Markdown code fences around the file content.
-   No trailing commas or comments.
-   Every record must match the selected training template.
-   Validate required fields, data types, empty strings, malformed JSON,
    and duplicate records.
-   Validate compatibility with the selected model's chat template or
    training recipe.
-   Keep source-document references in project metadata; do not add
    unsupported fields to the training JSONL.
-   Provide a downloadable copy of the dataset.

Example instruction-style record:

``` json
{"instruction":"What is the purpose of photosynthesis?","input":"","output":"Photosynthesis is the process by which green plants use light energy to convert carbon dioxide and water into sugars, releasing oxygen."}
```

Example chat-style record:

``` json
{"messages":[{"role":"user","content":"What is photosynthesis?"},{"role":"assistant","content":"Photosynthesis is the process by which green plants use light energy to convert carbon dioxide and water into sugars, releasing oxygen."}]}
```

These are examples only. The actual schema must be selected to match the
chosen model and training pipeline. Do not mix incompatible schemas in
one dataset.

#### Dataset review UI

Show:

-   Total records.
-   Valid records.
-   Records requiring review.
-   Duplicate or near-duplicate count.
-   Source coverage.
-   A searchable, paginated record table or card list.
-   Expandable record details with source file and page/section when
    available.
-   Inline editing for text fields.
-   Approve, reject, regenerate, and edit actions.
-   JSONL preview with syntax highlighting.
-   "Download dataset" action.

The user must explicitly approve the dataset before training. A
successful validation state should mean that the file is syntactically
valid and compatible with the selected recipe, not that every generated
answer is factually perfect. Provide a reminder to inspect sample
records.

### Stage D --- Choose model

Model selection should be simple and guided.

For each supported model, show:

-   Model name and publisher.
-   Short description and intended use.
-   Approximate download size.
-   Licence and source link.
-   Supported languages, where verified.
-   Supported training method.
-   Estimated memory requirement as a range.
-   Whether GGUF export is supported.
-   Compatibility status for the detected machine.

Model states:

-   Available to download.
-   Downloading.
-   Downloaded and verified.
-   Unsupported for this training workflow.
-   Incomplete or checksum mismatch.
-   Needs additional runtime components.

Use trusted model sources and verify checksums where available. Do not
execute arbitrary code or model repository scripts automatically.

### Stage E --- Check computer readiness

Before training, run a local environment diagnostic.

#### Checks

-   Operating system and architecture.
-   CPU model and available logical cores.
-   System RAM and currently available memory.
-   GPU model and available VRAM.
-   GPU driver availability.
-   CUDA availability and runtime compatibility, where relevant.
-   PyTorch device visibility.
-   Disk space available for model, cache, checkpoints, and export.
-   Required training and inference runtimes.
-   Model-specific memory and architecture compatibility.
-   Whether another process is likely to be consuming substantial GPU
    memory, if this can be measured safely.

#### User-facing result

Show a clear status:

-   **Ready:** Selected training profile is expected to run.
-   **Ready with limits:** Training can run with a smaller batch size,
    quantization, or other conservative settings.
-   **Not ready:** Explain the blocking issue and the simplest next
    step.
-   **Inference only:** The machine can run the model but should not
    attempt the selected training workflow.

Do not use GPU name alone to determine capability. Check actual
available VRAM and runtime connectivity. A detected GPU is not the same
as a working CUDA training environment.

#### Hardware-adaptive profiles

The system should select a tested profile based on actual available
resources, model architecture, sequence length, quantization support,
and training recipe.

Potential adaptations:

-   Choose a smaller supported base model.
-   Use 4-bit QLoRA only when supported by the selected stack and
    platform.
-   Reduce per-device batch size.
-   Use gradient accumulation.
-   Reduce maximum sequence length.
-   Enable gradient checkpointing when supported.
-   Use conservative data-loader settings.
-   Limit concurrent background tasks.
-   Select CPU mode only for a tested small-model configuration.

Do not expose a large list of training parameters by default. Show a
"Recommended setup" summary and keep advanced controls behind an
optional section.

### Stage F --- Training

Before starting, show a short confirmation:

-   Selected model.
-   Dataset record count.
-   Recommended training profile.
-   Expected resource use.
-   Estimated time range, if a reliable estimate is available.
-   Output location.
-   A clear warning if the computer may become slower during training.

Training screen:

-   Large, readable progress indicator.
-   Current stage in plain language.
-   Elapsed time.
-   Estimated remaining time or "Calculating estimate".
-   Current step and total steps, if available.
-   Training loss as an optional expandable metric.
-   GPU/CPU activity and memory use in a compact resource panel.
-   Pause only if the backend supports safe pause/resume.
-   Cancel with confirmation and safe checkpoint handling.
-   Expandable technical log for troubleshooting.

#### ETA design

Do not display a fabricated countdown. Use a staged estimate:

1.  Before training: show a rough range derived from prior benchmark
    data for the same model, hardware class, and configuration.
2.  During warm-up: show "Estimating training time".
3.  After sufficient steps: calculate ETA from observed step throughput.
4.  Update the estimate periodically using a smoothed throughput value.
5.  If throughput changes materially, update the estimate and label it
    as approximate.
6.  If no trustworthy estimate exists, show elapsed time and progress
    only.

Training completion must be based on the backend process result, not a
front-end timer.

### Stage G --- Test the model

After successful training:

-   Open a built-in chat panel.
-   Clearly identify the selected fine-tuned model.
-   Allow prompt entry and response generation.
-   Show response latency in a simple way.
-   Provide controls to clear the conversation and change generation
    settings through sensible defaults.
-   Offer a comparison with the base model when both are available.
-   Make it clear that model output can be incorrect.

### Stage H --- Export and use

Show available artefacts:

-   LoRA adapter.
-   Training configuration and run metadata.
-   Optional merged model, if supported.
-   GGUF export, if supported and successfully validated.

Before showing "Export complete":

-   Confirm that the output file exists.
-   Confirm non-zero file size.
-   Verify the conversion process exit code.
-   Run a format/load validation where possible.
-   Record checksum and export metadata.
-   Do not mark a failed or partial export as successful.

Provide:

-   "Download / Save model" action.
-   "Open in Tuner.ai" action.
-   Export folder location.
-   Supported runtime compatibility information.
-   Clear error and recovery guidance if export fails.

------------------------------------------------------------------------

## 6. Minimal application information architecture

Use a compact application shell with no unnecessary marketing pages.

### Primary navigation

1.  **Projects** --- create, open, and manage local projects.
2.  **Models** --- browse supported models and manage downloads.
3.  **Workspace** --- the active project workflow: documents, dataset,
    readiness, training, test, export.
4.  **Settings** --- storage, runtime, privacy, and diagnostics.

The active project should use a single guided workspace with a small
stage indicator:

`Documents → Dataset → Model → Ready check → Train → Test & export`

Avoid forcing users to navigate between separate pages for every stage.
Keep the current stage in the same workspace and preserve progress when
switching sections.

### Global application shell

-   Left: narrow navigation rail with icons and labels.
-   Top: project name, local status, and compact settings/profile area.
-   Main: focused workspace content.
-   Optional right-side details panel for logs, source information, or
    resource status.
-   Use consistent spacing and a restrained visual hierarchy.

------------------------------------------------------------------------

## 7. Visual design system

### Design direction

A premium, calm, light-theme desktop application. Glassmorphism should
be subtle and functional, not decorative. The UI should feel like a
carefully designed productivity tool rather than a generic AI landing
page.

### Visual principles

-   Warm off-white or very light neutral background.
-   White and translucent surfaces with restrained blur.
-   Fine neutral borders and soft, realistic shadows.
-   Dark charcoal text with accessible contrast.
-   One restrained accent colour for primary actions and progress.
-   Green only for successful states; amber for warnings; red for
    errors.
-   Avoid excessive gradients, glowing borders, neon colours, oversized
    headings, floating blobs, and decorative AI imagery.
-   Use real status information instead of decorative dashboard metrics.
-   Use small, consistent icons.
-   Keep transitions subtle and short.

### Typography

-   Use a highly readable modern sans-serif.
-   Clear hierarchy between page title, section title, body, labels, and
    metadata.
-   Avoid overly large headings in the workspace.
-   Use tabular numerals for timers, file sizes, and progress values.

### Motion and transitions

-   Short fade/slide transitions when changing workspace stages.
-   Subtle hover and pressed states.
-   Smooth progress updates without distracting motion.
-   Skeletons only while content is genuinely loading.
-   Respect reduced-motion system preferences.
-   Never animate critical status in a way that delays or hides it.

### Responsive behaviour

Primary target: desktop and laptop, where local training resources and
files are managed.

-   Support smaller laptop widths without horizontal overflow.
-   Collapse the navigation rail when space is limited.
-   Make tables scroll or switch to compact record cards.
-   Do not claim mobile training support unless the local runtime and
    hardware are genuinely supported.

------------------------------------------------------------------------

## 8. Recommended technical architecture

Use a local application architecture. A browser-only website cannot
reliably manage local GPU training, local model files, or long-running
native processes. Package the web UI with a local backend/runtime.

### Recommended shape

-   **Frontend:** React + TypeScript.
-   **UI styling:** Tailwind CSS or a consistent component system.
-   **Desktop shell:** Tauri or Electron. Evaluate Tauri first for a
    lighter footprint; Electron is an alternative if native integration
    requirements make it more practical.
-   **Local API/backend:** Python FastAPI service for model preparation,
    hardware checks, training orchestration, conversion, and inference
    integration.
-   **Training:** Hugging Face Transformers + PEFT + a tested
    quantization/training stack such as bitsandbytes where
    platform-compatible.
-   **Inference:** llama.cpp for supported GGUF models; optionally
    another local inference backend behind a provider interface.
-   **Metadata storage:** SQLite.
-   **Project files:** Local filesystem with project-level directories.
-   **Background jobs:** A persistent job manager with process
    supervision, status events, cancellation, and recovery.
-   **Frontend communication:** Local HTTP API plus WebSocket or
    Server-Sent Events for live progress.

If the product must remain a browser-accessible web app, define a
separate local agent/runtime installed on the user's computer. The
browser UI should connect to that agent through an authenticated local
channel. Do not pretend a remote web server can access the user's GPU or
local documents directly.

### Component responsibilities

#### Frontend

-   Project and workflow UI.
-   Document import interface.
-   Dataset editor and preview.
-   Model catalogue.
-   Hardware readiness summary.
-   Training progress and ETA.
-   Local chat interface.
-   Export and settings screens.

#### Local backend

-   File validation and text extraction.
-   Dataset generation and validation.
-   Model catalogue metadata and downloads.
-   Hardware and runtime diagnostics.
-   Training job lifecycle.
-   Checkpoint and adapter management.
-   GGUF conversion and validation.
-   Local inference process lifecycle.
-   Project metadata and event history.

#### Optional helper model service

-   Runs the small dataset assistant locally.
-   Generates candidate question/answer or instruction/response records.
-   Returns structured results to the dataset pipeline.
-   Must be isolated from training and inference processes where
    practical.
-   Must have resource limits so it does not compete excessively with
    training.

------------------------------------------------------------------------

## 9. Project and file organisation

Use a predictable project directory. Example:

``` text
TunerAI/
├── app/
│   ├── frontend/
│   ├── backend/
│   └── desktop-shell/
├── runtime/
│   ├── model-cache/
│   ├── python-env/
│   └── logs/
├── projects/
│   └── <project-id>/
│       ├── project.json
│       ├── sources/
│       ├── extracted/
│       ├── datasets/
│       │   ├── dataset.jsonl
│       │   └── dataset.validation.json
│       ├── models/
│       │   └── model-reference.json
│       ├── runs/
│       │   └── <run-id>/
│       │       ├── config.json
│       │       ├── logs/
│       │       ├── checkpoints/
│       │       ├── adapter/
│       │       └── metrics.json
│       └── exports/
│           └── <model-name>.gguf
└── app-data/
    ├── tuner.db
    ├── settings.json
    └── diagnostics/
```

This is a logical layout, not a requirement to place all runtime
dependencies inside the application folder. Use platform-appropriate
application data directories and allow users to choose a storage
location.

### File handling rules

-   Use generated IDs rather than trusting user filenames as internal
    identifiers.
-   Sanitize filenames and prevent path traversal.
-   Keep source files separate from extracted text and generated
    datasets.
-   Do not overwrite a user's source document.
-   Use temporary download files and atomic rename after checksum
    verification.
-   Keep training outputs isolated by run ID.
-   Provide storage usage and cleanup controls.
-   Never delete checkpoints or source files without clear user consent.

------------------------------------------------------------------------

## 10. Data model and persistence

Use SQLite for local metadata. Store large model weights and source
files on disk, not as database blobs.

Suggested entities:

### Project

-   `id`
-   `name`
-   `created_at`
-   `updated_at`
-   `status`
-   `active_stage`
-   `storage_path`

### SourceDocument

-   `id`
-   `project_id`
-   `original_name`
-   `stored_path`
-   `mime_type`
-   `size_bytes`
-   `sha256`
-   `processing_status`
-   `extraction_method`
-   `page_count`
-   `created_at`

### DatasetVersion

-   `id`
-   `project_id`
-   `version`
-   `jsonl_path`
-   `schema_type`
-   `record_count`
-   `valid_count`
-   `invalid_count`
-   `approved_at`
-   `created_at`

### DatasetRecord

-   `id`
-   `dataset_version_id`
-   `record_index`
-   `record_json`
-   `source_document_id`
-   `source_location`
-   `review_status`

For large datasets, store records in JSONL and use SQLite for indexes
and review metadata rather than duplicating all text unnecessarily.

### Model

-   `id`
-   `display_name`
-   `publisher`
-   `source_uri`
-   `revision`
-   `licence`
-   `architecture`
-   `download_size_bytes`
-   `local_path`
-   `sha256`
-   `training_support`
-   `gguf_export_support`
-   `compatibility_metadata`

### TrainingRun

-   `id`
-   `project_id`
-   `model_id`
-   `dataset_version_id`
-   `status`
-   `training_method`
-   `resolved_config_json`
-   `started_at`
-   `finished_at`
-   `elapsed_seconds`
-   `estimated_remaining_seconds`
-   `output_path`
-   `error_code`
-   `error_message`

### ExportArtifact

-   `id`
-   `training_run_id`
-   `format`
-   `file_path`
-   `size_bytes`
-   `sha256`
-   `validation_status`
-   `created_at`

------------------------------------------------------------------------

## 11. Local API contract

Define and version the local API. Example endpoint groups:

### Projects

-   `POST /api/v1/projects`
-   `GET /api/v1/projects`
-   `GET /api/v1/projects/{project_id}`
-   `PATCH /api/v1/projects/{project_id}`
-   `DELETE /api/v1/projects/{project_id}`

### Documents

-   `POST /api/v1/projects/{project_id}/documents`
-   `GET /api/v1/projects/{project_id}/documents`
-   `POST /api/v1/documents/{document_id}/process`
-   `DELETE /api/v1/documents/{document_id}`

### Dataset

-   `POST /api/v1/projects/{project_id}/dataset/generate`
-   `GET /api/v1/projects/{project_id}/dataset`
-   `GET /api/v1/projects/{project_id}/dataset/records`
-   `PATCH /api/v1/dataset/records/{record_id}`
-   `POST /api/v1/dataset/validate`
-   `POST /api/v1/dataset/approve`
-   `GET /api/v1/dataset/export`

### Models

-   `GET /api/v1/models`
-   `GET /api/v1/models/{model_id}`
-   `POST /api/v1/models/{model_id}/download`
-   `GET /api/v1/models/downloads/{job_id}`
-   `POST /api/v1/models/{model_id}/verify`

### Hardware and readiness

-   `GET /api/v1/system/diagnostics`
-   `POST /api/v1/system/diagnostics/run`
-   `POST /api/v1/training/readiness-check`

### Training

-   `POST /api/v1/training/runs`
-   `GET /api/v1/training/runs/{run_id}`
-   `POST /api/v1/training/runs/{run_id}/cancel`
-   `POST /api/v1/training/runs/{run_id}/pause`
-   `POST /api/v1/training/runs/{run_id}/resume`
-   `GET /api/v1/training/runs/{run_id}/events`

Pause and resume endpoints should only be enabled when the selected
training engine supports safe checkpoint-based resumption. Otherwise
omit or disable them with an explanation.

### Inference and export

-   `POST /api/v1/models/local/{model_id}/load`
-   `POST /api/v1/inference/sessions`
-   `POST /api/v1/inference/sessions/{session_id}/messages`
-   `POST /api/v1/exports/gguf`
-   `GET /api/v1/exports/{export_id}`
-   `POST /api/v1/exports/{export_id}/validate`

Use typed request/response schemas, structured errors, request IDs, and
API versioning.

------------------------------------------------------------------------

## 12. Training orchestration and hardware adaptation

Training must be controlled by a backend job manager, not by a browser
component.

### Training job lifecycle

``` text
CREATED
  → VALIDATING
  → PREPARING
  → RUNNING
  → SAVING
  → COMPLETED

Any active state may transition to:
  → CANCELLING
  → CANCELLED

Failure path:
  → FAILED
```

The backend must persist state transitions and recover stale jobs after
an application restart. It must not report completion until the training
process exits successfully and expected artefacts are verified.

### Readiness decision inputs

-   Model architecture and parameter count.
-   Quantization method and compatibility.
-   Available GPU VRAM, not just total VRAM.
-   System RAM available to the process.
-   CPU capability and available memory.
-   Dataset size and token distribution.
-   Sequence length.
-   Batch size and gradient accumulation.
-   Optimizer and precision.
-   Checkpoint and cache disk requirements.
-   OS, driver, CUDA, and library compatibility.

### Training profile output

Return a user-friendly profile:

-   Recommended model.
-   Training method.
-   Expected memory range.
-   Estimated disk requirement.
-   Recommended sequence length.
-   Expected performance class: Fast / Moderate / Slow.
-   Whether CPU fallback is available.
-   Blocking issues and recommended fixes.

Do not hard-code simplistic rules such as "4 GB VRAM means model X". Use
tested compatibility profiles and conservative memory estimates. Leave
headroom for the operating system and other GPU processes.

### Safety and reliability

-   Check disk space before download, training, checkpointing, and
    export.
-   Prevent simultaneous jobs from exhausting memory.
-   Capture process exit codes and stderr.
-   Detect out-of-memory failures and provide a safe retry profile.
-   Never automatically retry with destructive settings.
-   Keep the last valid checkpoint.
-   Use explicit cancellation semantics.
-   Ensure subprocesses are terminated safely when the user closes the
    app.
-   Do not run downloaded model repository code by default.

------------------------------------------------------------------------

## 13. Dataset quality and provenance

A successful JSON parse is not enough to guarantee a useful dataset.

Tuner.ai should validate:

-   JSON syntax and UTF-8.
-   Required fields for the selected schema.
-   Non-empty instruction and response content.
-   Duplicate and near-duplicate examples.
-   Excessively short or long examples.
-   Broken extraction artefacts.
-   Unsupported roles or message structures.
-   Context length against the chosen model's tokenizer.
-   Potentially sensitive content warnings where feasible.
-   Source traceability for each generated record.

For generated answers, retain provenance metadata separately so a user
can inspect the source document and location. Make it clear that
generated examples are candidates and can contain mistakes.

Do not silently invent facts to fill gaps in source documents. If source
content is insufficient, skip the example or mark it for review.

------------------------------------------------------------------------

## 14. Privacy, security, and trust

-   Default to local processing.
-   No telemetry containing document content, prompts, or model outputs.
-   Any optional telemetry must be opt-in and documented.
-   Show when a feature requires an internet connection.
-   Do not send user documents to cloud services without explicit
    consent.
-   Protect local API endpoints from arbitrary websites and cross-origin
    access.
-   Bind the local service to loopback by default.
-   Use a local authentication/session token between desktop shell and
    backend where appropriate.
-   Validate all file paths and uploads.
-   Verify model downloads with checksums and trusted source metadata.
-   Do not execute remote scripts or custom repository code
    automatically.
-   Keep secrets out of logs and project files.
-   Make deletion and storage controls understandable.

------------------------------------------------------------------------

## 15. Error handling and user communication

Use plain language first, technical details second.

Examples:

  -----------------------------------------------------------------------
  Situation               User-facing message     Recovery action
  ----------------------- ----------------------- -----------------------
  GPU not detected        "We couldn't find a     Run diagnostics; offer
                          usable GPU for          a compatible
                          training."              CPU/smaller-model
                                                  profile if available.

  CUDA unavailable        "Your graphics card is  Show driver/runtime
                          visible, but the        guidance and a recheck
                          training runtime cannot action.
                          use it yet."            

  Not enough memory       "This model is too      Recommend a smaller
                          large for the memory    model or lower-memory
                          currently available."   profile.

  Disk space low          "There isn't enough     Show required and
                          free space to safely    available space; allow
                          continue."              storage change.

  Invalid JSONL           "Some training examples Open the affected
                          need attention."        records.

  Download checksum       "The downloaded model   Discard the temporary
  mismatch                did not pass its file   file and retry.
                          check."                 

  Training failed         "Training stopped       Preserve
                          before it could         logs/checkpoints and
                          finish."                offer a safe next step.

  Export failed           "The model was trained, Keep the adapter and
                          but its export could    retry supported
                          not be verified."       conversion.
  -----------------------------------------------------------------------

Every error should include a stable error code in diagnostic logs, but
the code should not dominate the UI.

------------------------------------------------------------------------

## 16. Accessibility and usability requirements

-   Keyboard navigation for all major actions.
-   Visible focus states.
-   Accessible names for icon-only controls.
-   Sufficient text and status contrast.
-   Do not communicate state by colour alone.
-   Support reduced motion.
-   Clear empty states and loading states.
-   Confirm destructive actions.
-   Preserve user progress when moving between stages.
-   Use understandable units for memory and storage.
-   Avoid unexplained acronyms in the primary UI.

------------------------------------------------------------------------

## 17. Quality assurance and acceptance criteria

### Document pipeline

-   Supported files import without corrupting originals.
-   Extraction status and errors are visible.
-   Every generated record can be traced to its source when applicable.
-   Unsupported or encrypted files are clearly reported.

### Dataset

-   JSONL is valid UTF-8, one JSON object per line.
-   Selected schema matches the training recipe.
-   User can inspect, edit, approve, and download records.
-   Invalid records are identified with actionable explanations.
-   Dataset approval is required before training.

### Model management

-   Model metadata and licence are visible.
-   Downloads can resume or safely restart where supported.
-   Checksums are verified where available.
-   Incomplete files are never marked as ready.
-   Unsupported models are blocked from incompatible training paths.

### Hardware readiness

-   GPU detection is checked against actual runtime connectivity.
-   CPU-only environments are identified correctly.
-   Available VRAM and RAM are measured.
-   Disk capacity is checked.
-   Readiness result is model- and configuration-specific.

### Training

-   A supported training job starts and runs through the backend.
-   Progress events update the UI.
-   ETA is labelled approximate and based on observed or benchmark
    throughput.
-   Cancellation does not corrupt the project.
-   Failures preserve useful logs and valid checkpoints.
-   Completion is reported only after artefact verification.

### Inference and export

-   Fine-tuned model can be loaded in the supported local runtime.
-   User can send prompts and receive responses.
-   GGUF export is offered only for supported models.
-   Exported file is checked before success is displayed.
-   User can find and save the resulting model.

### UX

-   Main workflow can be completed without opening a terminal.
-   Default screens use plain language.
-   Advanced settings remain optional.
-   The application feels like one cohesive workspace, not a collection
    of unrelated pages.

------------------------------------------------------------------------

## 18. Implementation phases

### Phase 1 --- Foundation

-   Establish repository and application shell.
-   Implement desktop/local runtime connection.
-   Add SQLite project persistence.
-   Add local file storage and project creation.
-   Build visual design system and navigation.

**Exit condition:** User can create, reopen, and manage a local project.

### Phase 2 --- Document and dataset pipeline

-   Implement document import and extraction.
-   Add normalization and provenance.
-   Integrate the local dataset assistant.
-   Generate schema-specific JSONL.
-   Build dataset review, editing, validation, and approval.

**Exit condition:** User can create and approve a valid dataset without
using a terminal.

### Phase 3 --- Model catalogue and system diagnostics

-   Implement curated model metadata.
-   Add secure model download and checksum verification.
-   Implement GPU/CPU/RAM/disk diagnostics.
-   Add compatibility profiles and readiness recommendations.

**Exit condition:** User receives an honest, model-specific training
readiness result.

### Phase 4 --- Training engine

-   Integrate tested LoRA/QLoRA recipes.
-   Implement backend job manager.
-   Add progress events, ETA, cancellation, checkpointing, and logs.
-   Test supported hardware configurations.

**Exit condition:** A supported model can be fine-tuned reliably through
the UI.

### Phase 5 --- Local inference and GGUF export

-   Integrate local inference runtime.
-   Add model test chat.
-   Implement supported merge/conversion/quantization workflow.
-   Verify GGUF output and provide export controls.

**Exit condition:** User can test the fine-tuned model locally and
export a validated artefact.

### Phase 6 --- Hardening

-   Security and privacy review.
-   Recovery and interrupted-job tests.
-   Performance and memory tests.
-   Accessibility review.
-   Installer and update strategy.
-   Documentation and diagnostics export.

**Exit condition:** Release candidate passes the acceptance criteria.

------------------------------------------------------------------------

## 19. Antigravity build instructions

Treat this document as the product source of truth. Do not generate the
entire application as a superficial UI mock-up. Build the application in
working vertical slices, with real backend integration and verified
state.

### Non-negotiable instructions

1.  Build Tuner.ai as a local-first application, not a static marketing
    website.
2.  Use a desktop shell or a clearly defined local agent architecture to
    access local files and hardware.
3.  Keep React + TypeScript frontend code separate from backend training
    logic.
4.  Do not place training, file-system, or model-download logic inside
    the browser UI.
5.  Use typed API contracts and centralised error handling.
6.  Build the project and dataset pipeline before training integration.
7.  Make the dataset preview functional, not decorative.
8.  Detect real GPU/runtime availability. Never simulate successful
    hardware checks.
9.  Do not fake training progress, ETA, model downloads, or export
    completion.
10. Support only explicitly tested model/architecture combinations.
11. Implement CPU-only fallback only where a tested recipe exists.
12. Use actual training process events for progress and actual process
    results for completion.
13. Validate GGUF exports before marking them successful.
14. Preserve source documents and project data.
15. Keep all default processing local. Clearly identify any optional
    network access.
16. Use a polished light theme with restrained glassmorphism, subtle
    transitions, and accessible contrast.
17. Avoid generic AI gradients, excessive blur, glowing borders,
    decorative charts, and unnecessary dashboard cards.
18. Keep the main user journey inside one guided workspace.
19. Use realistic empty, loading, success, warning, and error states.
20. Do not mark a phase complete until its acceptance criteria pass.

### Required development approach

For each phase:

-   First inspect the existing repository and report its current
    structure.
-   Propose the files and modules to create or modify.
-   Implement one vertical slice end-to-end.
-   Run type checks, tests, and build checks.
-   Verify the UI against the real backend.
-   Report what is working, what is mocked (if anything), and what
    remains.
-   Never replace a real implementation with a fake success state to
    make a demo look complete.

### Suggested module boundaries

``` text
frontend/
  src/
    app/
    components/
    features/
      projects/
      documents/
      dataset/
      models/
      diagnostics/
      training/
      inference/
      exports/
      settings/
    services/
    hooks/
    types/
    styles/

backend/
  app/
    api/
    core/
    database/
    schemas/
    services/
      documents/
      dataset/
      models/
      diagnostics/
      training/
      inference/
      exports/
    workers/
    tests/

desktop-shell/
  src/
```

Keep the final module layout consistent with the chosen desktop shell
and backend packaging approach.

------------------------------------------------------------------------

## 20. Decisions to confirm during implementation

These decisions should be made deliberately rather than silently
assumed:

  -----------------------------------------------------------------------
  Decision                Recommended starting    Why
                          point                   
  ----------------------- ----------------------- -----------------------
  Desktop delivery        Tauri + React +         Provides a local app
                          TypeScript, subject to  experience with a web
                          native integration      UI.
                          proof                   

  Backend                 FastAPI local service   Python ecosystem is
                                                  practical for ML
                                                  tooling.

  Training method         LoRA/QLoRA              More practical than
                                                  full fine-tuning on
                                                  consumer hardware.

  Initial model catalogue Small curated, tested   Reduces compatibility
                          set                     and support risk.

  Dataset assistant       Optional small local    Keeps document
                          model                   preparation local and
                                                  resource-aware.

  Persistence             SQLite + filesystem     Simple local project
                                                  management.

  Inference               llama.cpp for           Mature local inference
                          compatible GGUF models  path for supported
                                                  formats.

  Model export            Adapter first; GGUF     Avoids promising
                          only where validated    unsupported
                                                  conversions.

  CPU training            Limited tested profiles Prevents unrealistic
                                                  performance promises.

  Network use             Model downloads only by Preserves local-first
                          default                 privacy.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 21. Product success measures

Measure product quality through outcomes, not decorative analytics:

-   Percentage of users who successfully import documents.
-   Percentage of projects that produce a valid, approved dataset.
-   Percentage of readiness checks that correctly predict training
    viability.
-   Training completion rate for supported hardware profiles.
-   Frequency of out-of-memory and runtime failures.
-   Percentage of successful, validated exports.
-   Time from project creation to first successful local inference.
-   User ability to complete the workflow without terminal commands.
-   Number of misleading or unverified success states: target zero.

------------------------------------------------------------------------

## 22. Final product definition

Tuner.ai is a **local model fine-tuning and testing workspace**. It
turns a complicated ML workflow into a guided sequence: add documents,
review a transparent JSONL dataset, select a compatible model, check the
computer, fine-tune with an adaptive profile, test the result, and
export a verified model.

The product should make complex operations feel simple without hiding
real limitations. Reliability, privacy, hardware honesty, dataset
quality, and a focused interface are more important than supporting
every model on day one.

**Build the dependable workflow first. Expand model coverage only after
each new training and export path is tested.**
