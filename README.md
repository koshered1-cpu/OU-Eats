# OU Eats Israel

Full-stack restaurant and hotel booking & ordering platform for OU-certified establishments in Jerusalem and across Israel.

## Folder Structure

```
ou-eats/
├── client/                  # React + Vite + Tailwind + GSAP frontend
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       └── components/
│           └── FunLoader.jsx
└── server/                  # Node.js + Express backend API
    ├── .env.example
    ├── index.js
    └── package.json
```

## Quick Start

1. **Start the Backend (`ou-eats/server`)**:
   ```bash
   cd ou-eats/server
   npm install
   npm start
   ```
2. **Start the Frontend (`ou-eats/client`)**:
   ```bash
   cd ou-eats/client
   npm install --legacy-peer-deps
   npm run dev
   ```
