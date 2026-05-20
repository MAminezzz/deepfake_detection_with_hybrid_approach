# Deepfake Detection — Hybrid Approach (ZEROFAKE)

Application web de détection de deepfakes vidéo par approche hybride **EfficientNet-B3** + **Swin Transformer**, avec interface React et API FastAPI.

## Structure

```
zerofake/
├── backend/     # API FastAPI, pipeline ML, MongoDB, Redis
├── frontend/    # React + Vite + Tailwind
└── docs/
```

## Prérequis

- Python 3.10+
- Node.js 18+
- MongoDB
- Redis (optionnel, cache)

## Installation

### Backend

```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Placer les poids dans backend/ml_models/ :
#   - efficientnet_b3_best.pth
#   - swin_transformer_best.pth
python run.py
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

- Frontend : http://localhost:5173  
- API : http://localhost:8000  

## Modèles ML

Les fichiers `.pth` sont versionnés via **Git LFS** (taille > 100 Mo pour Swin). Après clone :

```bash
git lfs install
git lfs pull
```

## Pipeline hybride

1. Extraction de visages (MTCNN) frame par frame  
2. **EfficientNet-B3** — classification rapide  
3. Si confiance < 85 % → **Swin Transformer**  
4. Verdict vidéo selon la majorité des visages analysés  

## Auteur

[MAminezzz](https://github.com/MAminezzz)
