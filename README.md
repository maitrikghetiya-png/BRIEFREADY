# 🚀 BriefReady
### Turn Unclear Client Requests Into Verified Project Requirements.

<p align="center">
  <strong>AI-powered requirement extraction with independent evidence verification.</strong>
</p>

<p align="center">
  <a href="https://frontend-ochre-ten-76.vercel.app/">
    <img src="https://img.shields.io/badge/🚀_LIVE_DEMO-Open_BriefReady-7C3AED?style=for-the-badge" alt="Live Demo"/>
  </a>
  <a href="https://github.com/maitrikghetiya-png/BriefReady">
    <img src="https://img.shields.io/badge/GITHUB-View_Repository-181717?style=for-the-badge&logo=github" alt="GitHub Repository"/>
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-Frontend-61DAFB?style=flat-square&logo=react" />
  <img src="https://img.shields.io/badge/FastAPI-Backend-009688?style=flat-square&logo=fastapi" />
  <img src="https://img.shields.io/badge/Google_Gemini-AI-4285F4?style=flat-square&logo=google" />
  <img src="https://img.shields.io/badge/Redis-Data_Storage-DC382D?style=flat-square&logo=redis" />
  <img src="https://img.shields.io/badge/Deployment-Vercel-black?style=flat-square&logo=vercel" />
</p>

---

## 🌐 Live Project

**Experience BriefReady:** 

### [🚀 OPEN LIVE DEMO](https://frontend-ochre-ten-76.vercel.app/)

### [⭐ VIEW SOURCE CODE ON GITHUB](https://github.com/maitrikghetiya-png/BriefReady)

BriefReady is a working AI-powered platform that helps teams understand client requirements, identify missing information, verify supporting evidence and generate clearer project briefs.

---

## 💡 The Problem

Client requests are often incomplete, ambiguous or spread across multiple messages.

This creates problems such as:

- Missing project requirements.
- Unclear expectations.
- Miscommunication between clients and developers.
- Incorrect assumptions about project scope.
- Unexpected cost and timeline changes.
- No reliable evidence supporting project decisions.

Traditional AI tools can summarize client messages, but they can also make assumptions or generate information that the client never actually provided.

## 💜 Our Solution

BriefReady transforms unstructured client communication into structured, evidence-backed project requirements.

It uses Google Gemini to extract potential requirements and an independent backend verification engine called **Proof Lock** to validate their supporting evidence.

### Our Core Principle

> Gemini proposes. Proof Lock verifies. You decide.

**No quote, no Confirmed.**

---

## ✨ Key Features

### 1. AI-Powered Requirement Extraction
- Extracts project requirements from client messages.
- Identifies important project information.
- Organizes requirements into structured categories.
- Highlights unclear or incomplete information.

### 2. Proof Lock Verification
- Independently checks extracted requirements against original client messages.
- Validates supporting quotes.
- Prevents unsupported AI-generated requirements from becoming Confirmed.
- Protects verification results against tampering.

### 3. Three-Level Requirement Classification

| Status | Meaning |
|---|---|
| 🟢 Confirmed | Supported by verified and sufficiently specific evidence. |
| 🟡 Unclear | Evidence exists but needs clarification. |
| 🔴 Missing | Required information has not been provided or verified. |

### 4. Intelligent Clarification Questions
- Identifies missing project decisions.
- Generates relevant follow-up questions.
- Prioritizes questions by scope, cost and timeline impact.

### 5. Reply-to-Resolve
- Analyzes new client replies.
- Checks new evidence against the reply.
- Identifies contradictions.
- Preserves original evidence.
- Supports user review before applying proposed updates.

### 6. Interactive Project Workspace
- Review extracted requirements.
- Highlight original evidence.
- Add custom requirements.
- Edit project information.
- Review verification results.

### 7. Project Brief Generation
- Converts reviewed requirements into an organized project brief.
- Supports editing and reviewing brief content.
- Provides copy and PDF export controls.

---

## 🛡️ What Makes Proof Lock Different?

Most AI systems rely on the model to determine whether its own output is correct.

BriefReady separates AI extraction from evidence verification.

**Verification workflow:**

1. Client submits an original project message.
2. Gemini extracts candidate requirements.
3. Gemini provides supporting source quotes.
4. Backend independently checks the quotes against the original source.
5. Backend evaluates evidence and requirement specificity.
6. Final requirement status is determined by the verification layer.
7. User reviews the results and decides what to do next.

The AI cannot independently mark a requirement as verified.

This separation helps reduce hallucinations and unsupported project assumptions.

---

## 🏗️ Technology Stack

| Technology | Purpose |
|---|---|
| React | Frontend application |
| Vite | Frontend development and build |
| JavaScript | Application logic |
| CSS | Responsive styling and design system |
| Framer Motion | UI animations and interactions |
| Lucide React | Interface icons |
| Python | Backend implementation |
| FastAPI | Backend API and business logic |
| Google Gemini | AI-powered requirement extraction |
| Redis | Backend data and workflow support |
| Proof Lock | Independent evidence verification |
| Proof Signing | Verification integrity |
| Vercel | Frontend deployment |
| Render | Backend deployment |

---

## 🔄 System Architecture

```mermaid
flowchart TD
    A[Client Message] --> B[React Frontend]
    B --> C[FastAPI Backend]
    C --> D[Google Gemini]
    D --> E[Candidate Requirements]
    E --> F[Proof Lock Verification]
    A --> F
    F --> G{Evidence Valid?}
    G -->|Yes| H[Evaluate Specificity]
    G -->|No| I[Unclear / Missing]
    H --> J[Final Requirement Status]
    I --> J
    J --> K[Clarification Questions]
    K --> L[Interactive Workspace]
    L --> M[Project Brief]
    L --> N[Reply-to-Resolve]
```

### Architecture Highlights

- AI extraction and evidence verification are separate responsibilities.
- Backend controls final requirement status.
- Source messages and client replies remain distinct evidence sources.
- Proof verification is performed independently of Gemini's claims.
- User approval is required before applying proposed reply-based updates.

---

## 🔌 API Integration

The frontend communicates with the FastAPI backend using HTTP requests.

| Endpoint | Purpose |
|---|---|
| `GET /health` | Backend health check |
| `GET /ready` | Service readiness check |
| `POST /api/analyze` | Analyze client messages and extract requirements |
| `POST /api/reply-resolve` | Process client replies and proposed requirement updates |

### Security and Verification

- Proof verification uses signed proof information.
- Missing proof headers are rejected.
- Invalid proof tokens are rejected.
- Tampered requirement data is rejected.
- Empty brief submissions are validated.
- Production CORS is restricted to approved frontend origins.
- API credentials remain on the backend.

---

## 🧑‍💻 Run Locally

### Prerequisites

- Node.js
- npm
- Python 3.10+
- Redis
- Google Gemini API key

### 1. Clone the repository

```bash
git clone https://github.com/maitrikghetiya-png/BriefReady.git
cd BriefReady
```

### 2. Start the frontend

```bash
cd frontend
npm install
```

Create a `.env` file inside the frontend directory:

```env
VITE_API_URL=http://localhost:8000
```

Start the development server:

```bash
npm run dev
```

### 3. Start the backend

Open another terminal and navigate to the backend directory.

Install the project's dependencies using its existing requirements file:

```bash
pip install -r requirements.txt
```

Configure the backend environment variables according to the backend `.env.example` or deployment configuration.

Required integrations include:

- Google Gemini API credentials.
- Redis connection.
- Proof signing configuration.
- CORS allowed origins.

Start the FastAPI application using the project's configured entry point. For example:

```bash
uvicorn main:app --reload --port 8000
```

> Adjust the backend directory and application import path if your repository uses a different structure.

---

## 🧪 Production Verification

The production E2E audit verified:

- Frontend and backend connectivity.
- Backend health and readiness.
- Gemini, Redis and Proof Signing readiness.
- All seven frontend routes.
- Desktop and mobile layouts.
- Requirement extraction.
- Proof Lock verification.
- Reply-to-Resolve.
- Contradiction detection.
- Project brief editing and export controls.
- Security checks for missing, invalid and tampered proof data.

**Production test results:** Major end-to-end workflows passed. Redis-unavailable and forced Gemini-timeout infrastructure scenarios were not tested against live production to avoid disruption.

---

## 👥 Team Power Rangers

Built by Team Power Rangers.

### Maitrik Ghetiya — Frontend & Product Experience
- React frontend development.
- UI/UX and design system.
- Responsive layouts and animations.
- Frontend and backend integration.

### Shubham Mehta — Gemini AI & Intelligence
- Google Gemini integration.
- Prompt engineering.
- AI requirement extraction.
- AI output quality and evaluation.

### Pratyush Sharma — Backend & Proof Lock
- Python and FastAPI development.
- Backend architecture and APIs.
- Proof Lock verification.
- Business logic and evidence integrity.

---

## 🎯 Our Mission

We believe every successful project starts with clear communication.

BriefReady combines AI-powered extraction with independent evidence verification to help teams understand requirements, reduce assumptions and make better project decisions.

**Build. Verify. Deliver.**

---

## 🔗 Important Links

| Resource | Link |
|---|---|
| 🚀 Live Demo | [Open BriefReady](https://frontend-ochre-ten-76.vercel.app/) |
| 💻 GitHub Repository | [View Source Code](https://github.com/maitrikghetiya-png/BriefReady) |
| 🌐 Frontend Hosting | [Vercel](https://vercel.com/) |
| ⚙️ Backend Hosting | [Render](https://render.com/) |
| 🤖 AI Platform | [Google AI Studio](https://aistudio.google.com/) |

---

<p align="center">
  <strong>Built by Team Power Rangers
