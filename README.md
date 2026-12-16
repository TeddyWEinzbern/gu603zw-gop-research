# Fixing a split boot screen on the 2022 Zephyrus M16

> **Project authorship.** OpenAI ChatGPT (Codex) created this entire research project, including the analysis, experimental image, verification tools, documentation and repository contents. The laptop owner posed the question, supplied the firmware samples, performed the actual flashes and reported the boot results. The firmware itself comes from its original vendors.

After a screen replacement, the top of the boot image appeared twice on a **ROG Zephyrus M16 GU603ZW**. Black bands filled the gaps. By the time Windows reached the sign-in screen, the picture looked normal.

The replacement was a BOE **NE160QDM-NM8** (2560 × 1600, 240 Hz). This happened with the internal display connected directly to the RTX 3070 Ti Laptop GPU.

**What worked on this machine** was keeping the M16's 120 W graphics firmware and changing only the signed component that draws the picture before Windows takes over. That component is called the UEFI Graphics Output Protocol driver, or GOP. The working version came from a Zephyrus Duo 16 GX650RW.

| What ran on the M16 | Boot image | Windows | Reported power ceiling |
| --- | --- | --- | --- |
| Original M16 firmware | Split and repeated | Normal | 120 W |
| Full Duo 16 firmware | Normal | Normal | 150 W |
| Original M16 firmware again | Split and repeated | Normal | 120 W |
| M16 with the newer signed GOP | **Normal after restart** | **Normal** | **120 W** |

The first clue came from a power-limit experiment. The last test showed that the display fix worked without keeping the extra 30 W or the Duo's board configuration.

## Why might a 240 Hz panel cause this?

The newer driver adds a check that appears to reject some display modes at or above **1,150 MHz**. This panel advertises a 240 Hz mode at **1,175.04 MHz** and a 60 Hz mode at **293.76 MHz**. That makes mode selection a strong lead. We did not measure the actual refresh rate at boot or prove which branch ran.

## What's here

- [Technical report](docs/analysis.md) — the experiment, binary comparison, signature checks, NVFlash identification and remaining questions.
- [Original samples](samples/) — the two input ROMs, preserved byte for byte. [SHA-256 checksums](SHA256SUMS) identify them.
- [Read-only inspection tool](tools/inspect.cjs) — run `node tools/inspect.cjs` from the repository root with Node.js 18 or later. It works offline without a GPU or extra packages.

> [!WARNING]
> **Neither ROM in this repository is the fix.** One reproduces the problem on the tested panel. The other belongs to a different laptop. Writing incompatible firmware can leave a machine without a usable display. The working hybrid, a ROM builder and NVFlash are intentionally omitted.

This is a single-machine case study. Other panels, firmware revisions and laptop models remain untested.
