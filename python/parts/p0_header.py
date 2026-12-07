#!/usr/bin/env python3
"""
CHESS SCOUT 8  -  Opening Lab for Chess.com and Lichess players
==============================================================

What it does (all in plain words):
  * Reads your games from Chess.com or Lichess and shows your profile:
    ratings, activity, results, how your games end, best/worst hours, tilt.
  * Works out your PLAYING STYLE (attacker, solid builder, gambiteer ...).
  * Shows your opening repertoire with scores adjusted for opponent strength.
  * Finds your OPENING LEAKS: positions where your usual move scores worse
    than another popular move at your level (live Lichess data).
  * Recommends the BEST OPENINGS AND GAMBITS FOR YOU at your level, for both
    colours, using millions of real games at your rating.
  * Checks any opening or gambit: "does it work at my rating?"
  * Scouts an opponent: what they play, where they struggle, what to play.
  * TRAINS openings with SPACED REPETITION (like flashcards): build decks
    from an opening, from your leaks, or against a specific opponent.
  * EXPORTS everything to the Opening Gym web app (python scoutv8.py export
    <user>), so you can practise on a clickable board in your browser.
  * ANALYSES YOUR GAMES MOVE BY MOVE with Stockfish (asks how many games):
    accuracy, blunders and mistakes, the tactics you missed (forks, pins,
    mates...), how you lose material, your endgames (which kinds you win,
    which you throw away), your clock habits, which openings to study, and a
    practice plan - split by bullet, blitz, rapid and all games together.
    Your missed tactics and blunders become PUZZLES you can train here or
    import into a Lichess Study. Stockfish is free; Chess Scout can download
    it for you (or uses a slow built-in checker without it).

How to run:
  * In Spyder: press F5 (or `%run scoutv8.py`) and use the menu.
  * In a terminal:  python scoutv8.py            (menu)
                    python scoutv8.py --help     (all commands)

Needs only standard Python 3.8+ (no installs; Stockfish is optional). Chess.com's public API needs
no key. Lichess's opening database needs a free personal token (the menu
helps you set it up once).
"""

import argparse
import concurrent.futures
import getpass
import gzip
import hashlib
import html
import json
import math
import os
import platform
import queue
import random
import re
import shutil
import subprocess
import sys
import tarfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
import zipfile
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

VERSION = "8.1"
APP_DIR = Path.home() / ".chess_scout"
USER_AGENT = "ChessScout/8.1 (personal opening trainer; Python urllib)"
