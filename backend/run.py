"""
Point d'entrée recommandé pour lancer le backend :

    cd zerofake/backend
    python run.py

Pendant une analyse vidéo, le terminal affiche des lignes [ANALYSE] et [STOCKAGE]
(frame par frame, temps, verdict, archivage).

Les traces KeyboardInterrupt / CancelledError à l'arrêt (Ctrl+C) sous Windows
sont souvent du bruit d'asyncio + PyTorch, pas un bug de ZEROFAKE.
"""
from app.main import run_server

if __name__ == "__main__":
    run_server()
