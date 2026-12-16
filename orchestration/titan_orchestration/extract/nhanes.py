"""CDC NHANES (public domain): DXA body composition joined later with body measures + demographics.

Files are SAS transport (.xpt). Cycles with whole-body DXA for adults: 2011-2018 (G, H, I, J).
Docs: https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DXX_J.htm
"""

from __future__ import annotations

import io

import pandas as pd

from .http import RateLimitedSession

BASE = "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/{year}/DataFiles/{file}.xpt"
CYCLES = {"G": 2011, "H": 2013, "I": 2015, "J": 2017}

# Only the columns we need: minimise data held, even though NHANES is de-identified.
COLUMNS = {
    "DEMO": ["SEQN", "RIAGENDR", "RIDAGEYR", "RIDRETH3", "WTMEC2YR"],
    "BMX": ["SEQN", "BMXWT", "BMXHT", "BMXBMI", "BMXWAIST", "BMXHIP"],
    "DXX": ["SEQN", "DXAEXSTS", "DXDTOPF", "DXDTOFAT", "DXDTOLE", "DXDTOBMC", "DXDTRPF"],
}


def file_url(component: str, cycle: str) -> str:
    return BASE.format(year=CYCLES[cycle], file=f"{component}_{cycle}")


def read_xpt(content: bytes, columns: list[str]) -> pd.DataFrame:
    df = pd.read_sas(io.BytesIO(content), format="xport", encoding="utf-8")
    keep = [c for c in columns if c in df.columns]
    return df[keep]


def extract_component(session: RateLimitedSession, component: str) -> pd.DataFrame:
    frames = []
    for cycle in CYCLES:
        resp = session.get(file_url(component, cycle))
        df = read_xpt(resp.content, COLUMNS[component])
        df["cycle"] = f"{CYCLES[cycle]}-{CYCLES[cycle] + 1}"
        frames.append(df)
    out = pd.concat(frames, ignore_index=True)
    out["SEQN"] = out["SEQN"].astype("int64")
    return out
