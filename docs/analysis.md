# GU603ZW pre-boot display failure after a panel replacement

[Plain-language summary](../README.md) · [Input checksums](../SHA256SUMS) · [Offline inspection](../tools/inspect.cjs)

**OpenAI ChatGPT (Codex) created this entire research project.** It carried out the binary comparison, built the private experimental image, wrote the tools and documentation, and prepared the repository. The owner identified the symptom, proposed experiments, supplied both vendor images, performed the hardware writes and reported the visible results. The owner also created the public repository on GitHub. The cited tools and vendor firmware belong to their respective authors.

## 1. What the experiment established

The owner fitted a 16-inch BOE NE160QDM-NM8 (BOE0CDC) to a 2022 ASUS ROG Zephyrus M16 GU603ZW with an RTX 3070 Ti Laptop GPU. The upper portion of the boot image looked correct. A dark band followed it, then the upper image repeated farther down, with more black below. The proportions were visual estimates. Windows sign-in and the desktop were normal.

The experiment began as a power-limit comparison. A complete GX650RW image unexpectedly fixed the boot screen. Restoring the M16 image reproduced the fault. That reversal implicated the firmware, but the two images differed in hundreds of thousands of byte positions. Power limits, board wiring and display code all changed together.

The decisive trial kept the GU603ZW image except for the donor GOP and its matching integrity data. After the owner restarted, the boot screen and Windows both displayed normally. Windows enumerated the internal BOE display under the NVIDIA adapter. The reported maximum returned to 120 W. **This isolates the effective change to the signed GOP package on this machine.** It does not isolate an individual instruction, prove a particular boot mode, or establish compatibility on another unit.

| Observation | GU603ZW | GX650RW | Experimental result |
|---|---|---|---|
| GPU PCI ID | `10DE:24A0` | `10DE:24A0` | `10DE:24A0` |
| Subsystem | `1043:1A8C` | `1043:1C0C` | `1043:1A8C` |
| VBIOS | `94.04.77.00.84` | `94.04.7F.00.C0` | `94.04.77.00.84` |
| GOP | `0x60010` | `0x60011` | `0x60011` |
| Default / maximum fields | 80 / 120 W | 115 / 150 W | 80 / 120 W |
| Pre-boot image | Repeated bands | Normal | Normal |

The host system firmware was GU603ZW.310. No system BIOS update was part of this test. Post-restart NVIDIA driver version was 617.14. A reported power ceiling is not a measurement of sustained power. [ASUS lists the M16 configuration](https://rog.asus.com/laptops/rog-zephyrus/rog-zephyrus-m16-2022-series/spec/) at 100 W plus 20 W Dynamic Boost. The 80 W field has a different context.

## 2. Choosing the comparison

1. **Look for a newer M16 sample.** A second owner’s [stock M16 backup](https://www.reddit.com/r/ZephyrusM16/comments/1ajp0vc/) was byte-identical to the supplied GU603ZW image. No verified newer same-board sample emerged. Some archive downloads were inaccessible, so the search cannot establish that none exists.
2. **Check other plausible explanations.** Full donor firmware changed external output routing and power policy. A software power limit would leave those other board differences intact. Switching to integrated graphics could change the boot path. Rewriting panel EDID could change the modes seen by every operating system. None of these changes formed part of the successful final test.
3. **Choose a known working GOP.** The [Ampere GOP Tools discussion](https://winraid.level1techs.com/t/gop-update-and-extraction-tool-ampere/105017) describes same-size signed updates, including `0x60010` to `0x60012`. A search through a Lenovo package and five Dell packages found no verified matching `0x60012`. The known-good `0x60011` was already in the GX650RW sample. We examined the public scripts as text to understand which integrity records belong to the GOP.
4. **Test the minimum practical change.** The private trial changed only the GOP, its descriptor/digest record and its signature block. It preserved the remaining bytes, including the M16 power table. No patched image, patch file, builder or flashing utility is distributed.

## 3. File layout and comparison

Both samples are 999,424 bytes. Offsets below refer to the complete files. Intervals use an exclusive upper bound. The two originals differ at 482,405 byte positions. Compressed data and shifted tables make that count a poor estimate of changed functionality.

| Interval | Different bytes | Interpretation |
|---|---:|---|
| `[0x00000, 0x09400)` | 3,045 | Front matter including integrity metadata |
| `[0x09400, 0x19200)` | 365 | Legacy image, BIT and DCB |
| `[0x19200, 0x2DA00)` | 83,099 | EFI PCI option ROM |
| `[0x2DA00, 0x33000)` | 147 | Extension data |
| `[0x33000, 0xC0E00)` | 395,328 | Extended firmware and tables |
| `[0xC0E00, 0xF4000)` | 421 | Trailing region |

The [NVIDIA DCB specification](https://download.nvidia.com/open-gpu-doc/DCB/2/DCB-4.x-Specification.html) explains the display path records. The first eight bytes at `0xED49` are `66 0F 80 02 20 00 61 04` in both files. The first connector at `0xEE95` is `47 00 02 00` in both. The interval `[0x10DBB, 0x18800)` also matches. External output entries differ. Matching static records alone cannot establish identical link training.

The power-related record at `0x8F741` in GU603ZW and `0x91652` in GX650RW contains three little-endian values in mW. The two triples are `1000, 80000, 120000` and `1000, 115000, 150000`. Changing just the latter pair in a disposable donor buffer added a mismatch at directory record `0x8558` in group `0x200`. It left GOP verification unchanged. This explains why reducing the donor's limit posed a different integrity problem.

## 4. What changed in the display driver

The PCI image occupies `0xA4` blocks of 512 bytes (83,968 bytes). EFI compression begins at relative offset `0x50`. [The decoder](../tools/efi.cjs) runs only on the two pinned inputs through the inspection script. The decompressed binaries identify themselves as `nvgop-ga1xx`.

| Field | M16 | Duo |
|---|---:|---:|
| Embedded date | 2021-05-07 | 2021-12-07 |
| Changelist | 29939424 | 30748330 |
| Decompressed PE bytes | 160,560 | 160,592 |
| .text virtual size | `0x20D33` | `0x20D43` |
| GOP PCI vendor/device fields | `0000:0000` | `10DE:24A0` |

Both full VBIOS images identify the same GPU. The different ID fields above are **inside the EFI image**. Replacing just the newer code while editing its header would change the signed bytes.

After allowing for address shifts, the most relevant code difference begins at **decompressed PE file offset** `0x129C1`. At `0x129CD` the newer image contains `81 7F 14 38 C1 01 00`, decoded as `cmp dword ptr [rdi+0x14], 0x1C138`. The following `setb` makes this an unsigned, strict less-than test. The old path calls the validator first and can continue after a failure when both flags are nonzero.

```text
Older path    accept = validate(mode) OR (flagA AND flagB)
Newer path    if flagA AND flagB
                  accept = unsigned(mode.field14) < 115000
              else
                  accept = validate(mode)
```

This describes a local gate. Later checks can still fail. The two flags are at `[rbx+0x49]` and `[rdi+0x22]`. Their exact meanings and runtime states are unknown. The code size difference and local comparison do not prove that every other instruction has equivalent semantics.

### Why the panel timing matters

The cached 384-byte EDID had three valid block checksums. Its base detailed timing and DisplayID 2.0 Type VII timing both give 2560 × 1600 active pixels, with 160 horizontal and 200 vertical blanking units. See the [Linux DRM EDID parser](https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/drm_edid.c) for the different timing encodings.

| Mode | Clock calculation | Pixel clock |
|---|---|---:|
| 60 Hz | 2720 × 1800 × 60 | 293.76 MHz |
| 240 Hz | 2720 × 1800 × 240 | 1175.04 MHz |

The old-style timing parser loads a 16-bit EDID clock into the field at `+0x14`. Other conversion paths scale the field by ten. These observations support a 10 kHz unit. Under that interpretation, the new limit is **1150 MHz**, only 25.04 MHz below the faster advertised mode. This is a pixel clock, unrelated to GPU core frequency or the donor's 115 W default.

One explanation is that the newer GOP rejects an unsuitable high-clock timing and falls back to a lower one. We did not capture pre-OS timing, branch execution, lane configuration, DSC state or fallback choice. Neither the repeated image nor the successful restart proves a DSC failure. A controlled test would measure the actual boot timing and compare otherwise identical display modes on opposite sides of the threshold.

## 5. Integrity checks and negative controls

The EFI driver's Microsoft Authenticode signature and NVIDIA's GOP signature are separate checks. The donor's extracted PE digest matched the signed content, and a signature-only CMS check succeeded. This did not evaluate the machine's entire Secure Boot trust store or revocation lists.

The NVIDIA directory contains 114 regular entries and one special record. We identified 4 records in `0x100`, 107 in `0x200`, one in `0x800` and three with a zero group field. These names describe observed fields in this pair of images. They are not a vendor specification.

- The special record contains `128b113r20b32iR44b`. Taking the 128-byte header, 20 descriptor bytes from each regular record and the final 44-byte descriptor gives 2,452 bytes. SHA-256 matches the stored directory digest in both originals. This selection skips the individual digest values.
- The GOP record starts at `0x7E3C`. Using the embedded public modulus from the M16, exponent 65537, RSA-3072 PSS, SHA-256 and a 32-byte salt, the message `SHA256(whole GOP image) || 28-byte signature header` verifies for each matched pair. Both crossed pairs fail. The script recomputes this hash from the actual image.
- The two original files pass 114/114 and 112/114 regular raw comparisons respectively. Donor records `0x7684` and `0x8D44` differ from their stored digests. The cause remains open. Neither of those donor regions went into the experimental image.

| In-memory test on M16 base | Regular digests | NVIDIA GOP signature |
|---|---:|---|
| Original | 114/114 | Pass |
| Donor GOP alone | 113/114 | Fail |
| Donor GOP and corresponding digest | 114/114 | Fail |
| Donor GOP with matching integrity records | 114/114 | Pass |

Single-bit changes to the GOP data, signature header or signature body each failed verification. The final local artifact differed from stock at 83,518 byte positions. The digest of the directory itself stayed equal to stock. For `0x100` and `0x200`, all identified effective inputs, public keys and signature blocks matched stock. A direct concatenation of record digests plus header failed even on the unmodified controls. **Independent verification of those two signatures remains unresolved.** A successful restart is separate operational evidence.

## 6. NVFlash identification and hardware observations

The owner confirmed using the local `nvflash.exe`. Static inspection found the banner construction `NVIDIA Firmware Update Utility (Version SWORD23)`. The executable has no usable numeric Windows file version. The PE timestamp is 2020-10-16 11:21:35 UTC. A timestamp is weak provenance and cannot identify an upstream release.

| Property | Observed value |
|---|---|
| Size | 10,616,296 bytes |
| SHA-256 | `fdbb771f1c209a7e97d39750dfc0363322903c5e157f0163ece817e1c97a7a23` |
| Windows Authenticode status | `HashMismatch` |
| Exact upstream NVFlash release | Unknown |

Windows found a mismatch between the executable and its signed digest. The banner label and hash distinguish this particular file. They do not establish who changed it, what checks it implements, or whether any particular official release would accept the same image. No comparison run with stock NVFlash, NVFlashK or another variant was performed. Do not interpret the result as evidence that a modified flasher is required. The executable is excluded.

**Before restart**, the NVIDIA driver exposed 593,920 bytes of session data. These were byte-identical to the experimental file's `[0x9400, 0x9A400)` range. The range includes the complete GOP and the power record. Its SHA-256 was `c10cabeb2bd8d6eee9da5598cb41baef664a24e790bb30455dcdc96fdec9dc92`. This was a driver cache, not a complete EEPROM readback. In particular, it omits the front signature area.

**After restart**, the owner saw a normal boot picture and Windows session. The same byte comparison and hash matched again. The session exposed GOP `0x60011`. The system reported `94.04.77.00.84`, subsystem `1043:1A8C` and 80/120 W default/maximum. This distinction matters because the VBIOS version string alone cannot distinguish the stock and working images.

A cold start after complete power removal, external connectors, alternate MUX modes, suspend/resume, sustained GPU load and long-term reliability were not independently tested.

## 7. Reproducing the offline observations

Run `node tools/inspect.cjs` with Node.js 18 or later. No installation, administrator privileges or NVIDIA hardware are needed. Input hashes are checked before parsing. The report prints both EFI build records, decompressed hashes, comparison bytes, power fields, directory checks and matched/crossed GOP signature results. The donor's two raw mismatches are expected for this specific dump.

The public tool only reads the two originals. Hardware observations and experimental-image tests above are historical results. They cannot be rerun from this repository alone. No raw EDID, registry export, personal paths, serial-number logs, finished firmware or flashing commands are included.
