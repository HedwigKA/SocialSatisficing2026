# Dokumentasi Interactive Web GUI — SocialSatisficing2023

Dokumentasi ini menjelaskan arsitektur, cara menjalankan, panduan penggunaan, pemetaan rumus ke source code asli paper, serta API internal dari **SocialSatisficing2023 Studio (Interactive Web GUI)**.

---

## 1. Gambaran Umum

Web GUI ini dibangun di atas source code asli paper *Social Satisficing (Multi-Agent Reinforcement Learning with Satisficing)* **tanpa mengubah satu baris pun file asli paper** (`env.py`, `model.py`, `model_RS.py`, `model_Qshare.py`, dan `main_*.py`).

Fitur utama yang disediakan:
- **Visualisasi Grid 9×9 (`SuboptimaWorld`)**: pergerakan semua agen secara real-time, jejak langkah (*trail*), overlay heatmap $\max_a Q(s,a)$ dan $\sum_a \tau(s,a)$, panah *policy*, serta inspeksi detail nilai per sel.
- **Simulasi Perhitungan Rumus Real-Time**: menampilkan persamaan matematika beserta **substitusi angka aktual** pada setiap langkah (*action selection*, transisi lingkungan, update TD Q-learning, update reliabilitas $\tau$, update $E_G$/$N_G$, dan mekanisme *sharing* antar-agen di akhir episode).
- **Grafik Real-Time & Benchmark Paper**: grafik Reward per Episode, dinamika $E_G$ & $R_G$ (atau $\varepsilon$-decay), jumlah langkah (*steps*), distribusi goal (`1`–`8`), serta perbandingan multi-algoritma berbasis *batch* multi-simulasi.
- **100% Lokal & Offline**: berjalan di laptop lokal menggunakan **Python 3 standar + NumPy** saja (tanpa perlu Node.js, CDN internet, atau instalasi library tambahan).

---

## 2. Struktur File

Seluruh file GUI diletakkan di dalam folder `SocialSatisficing2023-main`:

```text
SocialSatisficing2023-main/
├── env.py                        # [Asli] Environment GridWorld & SuboptimaWorld (9x9)
├── model.py                      # [Asli] Q_learning, RS, dan GRC
├── model_RS.py                   # [Asli] RS + share_RS()
├── model_Qshare.py               # [Asli] Q_learning + EpsGreedy + share_Q()
├── main_*.py                     # [Asli] Script eksperimen paper
│
├── start_gui.bat                 # [Baru] Launcher klik-2x untuk Windows
├── run_gui.py                    # [Baru] Entry point CLI Python
├── GUI_DOCUMENTATION.md          # [Baru] Dokumentasi ini
└── gui/                          # [Baru] Paket Web GUI
    ├── engine.py                 # Wrapper simulasi terinstrumentasi (rekam trace rumus)
    ├── server.py                 # HTTP server lokal & REST API JSON
    ├── index.html                # Struktur halaman Web GUI
    ├── style.css                 # Styling tema Terang & Gelap (Light/Dark Mode)
    ├── formulas.js               # Renderer perhitungan rumus real-time
    ├── charts.js                 # Renderer grafik HTML5 Canvas (HiDPI, offline)
    └── app.js                    # Controller interaksi UI, grid canvas, & playback
```

---

## 3. Prasyarat & Cara Menjalankan

### Prasyarat
- **Python 3.10+** (teruji pada Python 3.13) dengan library **NumPy** terpasang.
- Browser modern (Chrome, Edge, Firefox) atau Simple Browser bawaan IDE.

### Opsi A — Klik 2× di Windows Explorer
Buka folder `SocialSatisficing2023-main`, lalu klik 2× **`start_gui.bat`**. Script akan mendeteksi Python otomatis, menyalakan server di `http://127.0.0.1:8765`, dan membuka browser.

### Opsi B — Lewat Terminal IDE (VS Code / Antigravity / PyCharm)
```powershell
cd "E:\University\Sanata Dharma\Skripsi - Multi-Agent\SocialSatisficing2023-main"
.\start_gui.bat
```
Atau langsung menjalankan `run_gui.py`:
```powershell
cd "E:\University\Sanata Dharma\Skripsi - Multi-Agent\SocialSatisficing2023-main"
& "$env:LOCALAPPDATA\Programs\Python\Python313\python.exe" run_gui.py
```

### Opsi C — Menggunakan Tombol Run (▶) di IDE
1. Buka `run_gui.py`.
2. Pastikan Python Interpreter IDE diset ke Python 3.13 (`%LOCALAPPDATA%\Programs\Python\Python313\python.exe`).
3. Klik tombol **Run (▶)**.

### Argumen CLI Opsional (`run_gui.py`)
| Flag | Default | Keterangan |
| :--- | :--- | :--- |
| `--host` | `127.0.0.1` | Alamat host binding server lokal |
| `--port` | `8765` | Port server (otomatis mencari port bebas berikutnya jika sedang terpakai) |
| `--no-browser` | *(off)* | Menjalankan server tanpa membuka tab browser otomatis (cocok untuk Simple Browser IDE) |

> **Tips Simple Browser di VS Code / Antigravity**: jalankan `run_gui.py --no-browser`, lalu tekan `Ctrl + Shift + P` → **Simple Browser: Show** → masukkan `http://127.0.0.1:8765`.
> Tekan **`Ctrl + C`** di terminal untuk menghentikan server.

---

## 4. Panduan Antarmuka & Penggunaan

### 4.1 Bar Kontrol Atas
- **Algoritma**: pilih salah satu dari 4 mode algoritma:
  1. `Social Satisficing (Multi-GRC)` — sesuai `main_social_satisficing.py`
  2. `Single-Agent GRC (Fixed ℵ)` — sesuai `main_GRC.py`
  3. `RS-Share (Multi-Agent RS)` — sesuai `main_RS.py`
  4. `Q-Learning Share (ε-Greedy)` — sesuai `main_Qleaning.py`
- **Tombol Playback**:
  - `▶ Play / ⏸ Pause`: menjalankan atau menjeda simulasi otomatis.
  - `+1 Step`: memajukan simulasi **1 langkah** — paling ideal untuk mengamati substitusi angka pada setiap rumus.
  - `+1 Epi`: menyelesaikan 1 episode penuh beserta proses *sharing* di akhir episode.
  - `+10`, `+50`, `+100`: mempercepat simulasi sebanyak 10, 50, atau 100 episode sekaligus untuk mengamati konvergensi grafik dan heatmap.
  - `↺ Reset`: mengulang simulasi dari episode 0 (kurva yang sudah disimpan di tab Perbandingan tetap terjaga).
- **Kecepatan**: memilih interval playback dari `Step Lambat (500ms)` hingga `Ultra (20 epi/tick)`.
- **⚙ Parameter**: membuka/menutup panel pengaturan hyperparameter.
- **🌙 / ☀**: mengganti tema tampilan antara **Light Mode** (cocok untuk proyektor/screenshot skripsi) dan **Dark Mode**.

### 4.2 Pengaturan Hyperparameter
| Parameter | Simbol | Default | Berlaku pada Algoritma |
| :--- | :---: | :---: | :--- |
| `N_agent` | $N$ | `4` (`1` pada Single GRC) | Social Satisficing, RS-Share, Q-Share |
| `lr` | $\alpha$ | `0.1` | Semua algoritma |
| `dr` | $\gamma$ | `0.9` | Semua algoritma |
| `aleph` | $\aleph_0$ | `0.0` (`6.5` pada Single GRC) | Social Satisficing, Single GRC, RS-Share |
| `tau_alpha` | $\alpha_\tau$ | `0.1` | Social Satisficing, Single GRC, RS-Share |
| `tau_gamma` | $\gamma_\tau$ | `0.9` | Social Satisficing, Single GRC, RS-Share |
| `EG_gamma` | $\gamma_G$ | `0.9` | Social Satisficing, Single GRC |
| `TG` | $T_G$ | `600` | Q-Learning Share |
| `Max Episodes` | — | `1000` | Semua algoritma |
| `Seed` | — | *(Acak)* | Semua algoritma (isi angka bulat agar eksperimen reprodusibel) |

> Pada mode **Single-Agent GRC**, tersedia tombol preset cepat **`6.5`**, **`7.5`**, dan **`8.5`** untuk mereplikasi perbandingan pada `fig3-1.png`.

### 4.3 Panel Grid Environment (`SuboptimaWorld` 9×9)
Peta `SuboptimaWorld` memiliki 81 state ($s = 9 \cdot \text{row} + \text{col}$), titik start di tengah `(4, 4)` ($s = 40$), dan 8 titik reward di tepi grid:

| Koordinat `(row, col)` | State `s` | Nilai Reward | Keterangan |
| :---: | :---: | :---: | :--- |
| `(0, 2)` | `2` | **8** | **Optimum Global (★8)** |
| `(8, 6)` | `78` | **7** | Suboptimum |
| `(6, 0)` | `54` | **6** | Suboptimum |
| `(2, 8)` | `26` | **5** | Suboptimum |
| `(6, 8)` | `62` | **4** | Suboptimum |
| `(2, 0)` | `18` | **3** | Suboptimum |
| `(8, 2)` | `74` | **2** | Suboptimum |
| `(0, 6)` | `6` | **1** | Suboptimum |

Interaksi pada panel Grid:
- **Mode Tampilan (`Multi-Grid (Per Agen)` vs `1 Grid Gabungan`)**:
  - **Multi-Grid (default)**: menampilkan **1 GridWorld 9×9 terpisah untuk setiap agen** secara berdampingan sehingga perbedaan Q-Table ($Q_i$), reliabilitas ($\tau_i$), pergerakan, dan arah belok antar agen langsung terlihat serentak (serta kontrasnya saat dibandingkan dengan Q-Share yang menyamakan Q-Table).
  - **1 Grid Gabungan**: menggabungkan seluruh agen pada satu grid besar untuk zoom detail.
- **Overlay**: pilih `Heatmap max Q(s,a)` (intensitas nilai reward terpropagasi), `Heatmap Σ τ(s,a)` (intensitas eksplorasi/reliabilitas), atau `Tanpa Heatmap`.
- **Panah Penentu Arah**:
  - `Panah: Penentu Arah (argmax RS)` *(default)*: menampilkan arah aktual yang dipilih agen berdasarkan $\arg\max_a \text{RS}_i(s,a)$ (jika ada beberapa aksi seri ditampilkan panah ganda tipis; saat sudah pasti 1 arah ditampilkan panah tunggal tegas).
  - `Panah: argmax Q(s,a)`: menampilkan arah greedy murni berdasarkan Q-Table agen.
  - `Panah: Mati`: menyembunyikan panah.
- **Fokus Rumus & Inspektor Sel**: klik sel mana saja pada **grid agen mana saja** untuk memindahkan fokus panel rumus real-time ke agen tersebut, melihat tabel 4 arah (`UP`, `DOWN`, `LEFT`, `RIGHT`), sekaligus melihat strip **Perbandingan Q & Penentu Arah Antar Agen** pada sel yang sama.

### 4.4 Panel Simulasi Perhitungan Rumus Real-Time
Menampilkan 4–5 blok terurut yang selalu diperbarui pada setiap langkah:
1. **Pemilihan Aksi**: menampilkan perhitungan $D_G$, status *Satisficed* vs *Unsatisficed*, $\aleph(s)$, dan nilai $\text{RS}(s,a)$ untuk ke-4 arah (atau $\varepsilon$ dan hasil acak $u$ pada Q-Share) dengan highlight hijau pada aksi pemenang.
2. **Transisi Lingkungan**: state asal $s$, aksi terpilih $a$, state tujuan $s'$, reward $r$, dan flag `done`.
3. **Update Q-Value**: perhitungan TD error dan perubahan $Q_{\text{lama}} \to Q_{\text{baru}}$.
4. **Update Reliabilitas $\tau(s,a)$**: perhitungan $\tau_{\text{curr}}$, $a_{\text{up}}$, $\tau_{\text{post}}$, dan $\tau$ total (untuk Social Satisficing, GRC, RS-Share).
5. **Update Global & Sharing Antar-Agen**: perhitungan $E_G, N_G$ di akhir episode agen, serta mekanisme *sharing* kelompok ($R_G \leftarrow \max_i E_{G,i}$, `share_RS`, atau `share_Q`).

### 4.5 Grafik Live & Tab Perbandingan Benchmark
- **Tab Grafik Live Simulasi**:
  1. **Reward per Episode**: Mean, Max, dan garis per agen (mendukung *Moving Average smoothing* 1 / 5 / 15 / 30).
  2. **Dinamika $E_G$ & $R_G$** (pada GRC / Social Satisficing, mirip `fig5-1.png`) atau **Kurva $\varepsilon$-Decay** (pada Q-Share).
  3. **Jumlah Langkah (Steps) per Episode**: memantau konvergensi menuju jalur terpendek.
  4. **Distribusi Goal (`R=1..8`)**: membandingkan total kumulatif vs 200 pencapaian terakhir, dengan penekanan warna hijau untuk optimum `R=8`.
- **Tab Perbandingan Algoritma (Paper Benchmark)**:
  - Klik **`+ Simpan ke Perbandingan`** untuk menyimpan kurva simulasi aktif ke grafik perbandingan.
  - Gunakan form **Batch Multi-Simulasi** (mis. `10 simulasi × 300 episode`) untuk menghasilkan kurva rata-rata beberapa eksperimen layaknya `fig3-3.png` (Mean Reward) dan `fig3-4.png` (Max Reward), lalu membandingkan beberapa algoritma sekaligus dalam satu grafik.

---

## 5. Referensi Rumus Matematika & Pemetaan Kode Asli

### 5.1 TD Q-Learning (`model.py` → `Q_learning.update_Q`)
$$\text{TD} = r + \gamma \max_{a'} Q(s', a') - Q(s, a)$$
$$Q(s, a) \leftarrow Q(s, a) + \alpha \cdot \text{TD}$$

### 5.2 Reliabilitas $\tau(s, a)$ (`model.py` → `RS.update`)
$$\tau_{\text{curr}}(s, a) \leftarrow \tau_{\text{curr}}(s, a) + 1$$
$$a_{\text{up}} = \arg\max_{a'} Q(s', a')$$
$$\tau_{\text{post}}(s, a) \leftarrow \tau_{\text{post}}(s, a) + \alpha_\tau \left(\gamma_\tau \cdot \tau(s', a_{\text{up}}) - \tau_{\text{post}}(s, a)\right)$$
$$\tau(s, a) = \tau_{\text{curr}}(s, a) + \tau_{\text{post}}(s, a)$$

### 5.3 Action Selection — RS & GRC (`model.py` → `GRC.get_select_action`)
$$D_G = \min(E_G - R_G,\; 0)$$
$$\aleph(s) = \max_{a} Q(s, a) - D_G$$
$$\text{RS}(s, a) = \tau(s, a) \cdot \big(Q(s, a) - \aleph(s)\big)$$
$$a^* = \arg\max_{a} \text{RS}(s, a)$$
*(Pada RS-Share di `model_RS.py`, $\aleph(s)$ langsung diambil dari vektor `reference[s]` tanpa komponen $D_G$.)*

### 5.4 Update Ekspektasi Global (`model.py` → `GRC.update_GRC_params`)
$$E_G \leftarrow \frac{r + \gamma_G \cdot (N_G \cdot E_G)}{1 + \gamma_G \cdot N_G}, \qquad N_G \leftarrow 1 + \gamma_G \cdot N_G$$

### 5.5 Mekanisme Sharing Antar-Agen di Akhir Episode
- **Social Satisficing** (`main_social_satisficing.py`):
  $$R_G \leftarrow \max_{i \in \{0, \dots, N-1\}} E_{G, i}$$
- **RS-Share** (`model_RS.py` → `RS.share_RS`):
  $$\aleph(s) \leftarrow \max_{i} \max_{a} Q_i(s, a) \quad \forall s$$
- **Q-Learning Share** (`model_Qshare.py` → `EpsGreedy.select_action`, `agent.share_Q`):
  $$\varepsilon = \max\!\left(1 - \frac{\text{episode}}{T_G},\; 0\right), \qquad Q(s, a) \leftarrow \max_{i} Q_i(s, a) \quad \forall (s, a)$$

---

## 6. Referensi REST API Lokal (`gui/server.py`)

Jika ingin mengembangkan GUI lebih lanjut atau menghubungkannya ke skrip lain, server menyediakan endpoint JSON berikut:

| Method | Endpoint | Body / Query | Fungsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/state` | `?inspect_agent=0&inspect_cell=40` | Mengambil snapshot lengkap state, grid, trace rumus, dan histori grafik |
| `POST` | `/api/reset` | `{algorithm, params, seed, keep_comparisons}` | Mereset simulasi dengan algoritma & hyperparameter baru |
| `POST` | `/api/step` | `{steps, inspect_agent, inspect_cell}` | Menjalankan `steps` tick langkah ke depan |
| `POST` | `/api/episode` | `{count, inspect_agent, inspect_cell}` | Menyelesaikan `count` episode penuh |
| `POST` | `/api/compare/save` | `{label, inspect_agent, inspect_cell}` | Menyimpan kurva run saat ini ke daftar perbandingan |
| `POST` | `/api/compare/batch` | `{algorithm, params, n_sims, n_episodes, label}` | Menjalankan batch multi-simulasi rata-rata dan menyimpannya ke perbandingan |
| `POST` | `/api/compare/clear` | `{inspect_agent, inspect_cell}` | Menghapus seluruh kurva perbandingan tersimpan |

---

## 7. Troubleshooting

- **`Python tidak ditemukan` saat menjalankan `start_gui.bat`**: pastikan Python 3 sudah terpasang (atau tambahkan path `python.exe` Anda ke variabel `PATH` Windows).
- **Port 8765 sudah dipakai**: server secara otomatis akan mencoba port berikutnya (`8766`–`8784`) dan mencetak URL aktif di terminal.
- **Grafik tampak sangat fluktuatif pada 1 simulasi**: naikkan nilai **Smoothing (MA)** di kanan atas panel grafik (mis. `15` atau `30`), atau jalankan **Batch Multi-Simulasi** di tab *Perbandingan Algoritma*.
- **Menutup server**: tekan `Ctrl + C` pada jendela terminal tempat server berjalan.
