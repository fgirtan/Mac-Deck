# Mac Deck

iPhone-ul (13 mini, orizontal) devine un deck de control pentru Mac: grilă de butoane cu logo-uri, slidere pentru volum și luminozitate, pagini dedicate pentru aplicații.

Specificațiile complete sunt în [SPEC.md](SPEC.md).

## Status

| Etapă | Conținut | Status |
|---|---|---|
| 1 | Nucleu: grilă 5×3 cu swipe, slidere, deschidere aplicații/site-uri, profil Chrome, iconițe, HTTPS, ecran mereu aprins, mod repaus | ✅ gata, de testat pe Mac |
| 2 | Configurator pe Mac (`http://localhost:8765/config`) | ✅ gata, de testat pe Mac |
| 3 | Pagini Spotify, Google Meet, Activity Monitor | ✅ gata, de testat pe Mac |
| 4 | Claude: prompturi automate, liste Pinned / Artefacte | ✅ gata, de testat pe Mac |
| 5 | Screaming Frog, MeetGeek | ✅ gata, de testat pe Mac |
| 6 | Următorul meeting, insigne, macro „Pornește ziua”, prompt vocal, snippets, Focus, Pomodoro, analiză SEO, crawl site curent, microfon, ieșire audio, ferestre, apăsare lungă, profiluri | ✅ gata, de testat pe Mac |

Totul a fost testat în modul simulat. Automatizările care depind de aplicațiile tale (Claude, MeetGeek, Screaming Frog, Spotify Web, Meet) pot avea nevoie de mici ajustări din configurator, după ce le încerci pe Mac.

## Instalare rapidă (o singură dată)

1. Descarcă proiectul, dacă nu l-ai descărcat deja:
   ```bash
   git clone https://github.com/fgirtan/mac-deck.git ~/mac-deck
   ```
2. În Finder, în folderul **mac-deck**, dă **dublu-click pe `Instaleaza Mac Deck.command`**.

Gata. De acum:
- **Serverul pornește singur** la fiecare login și rulează în fundal, fără Terminal.
- **Aplicația „Mac Deck”** apare în Launchpad și în Spotlight (⌘ Space → „Mac Deck”). Poți s-o tragi în Dock. La fiecare deschidere:
  - descarcă actualizările;
  - repornește serverul dacă e nevoie;
  - deschide configuratorul.
- **În configurator:**
  - butonul **⟳ Actualizează** face același lucru, direct din browser;
  - **📱 iPhone → Repornește serverul**;
  - adresele pentru telefon.
- Pe iPhone deschizi **Deck** de pe ecranul principal. Cu `python3 -m macdeck --no-code` sau bifa din 📱 iPhone, nu mai ai nevoie nici de cod.

La prima actualizare, macOS poate întreba dacă „Mac Deck” are voie să acceseze folderul în care e proiectul (de ex. Documents): alege **Allow**.

## Instalare pe Mac (detaliat)

Ai nevoie doar de Python 3, care vine cu Command Line Tools de la Apple. Dacă nu sunt instalate, macOS le oferă automat la prima comandă `python3` sau `git`.

1. Descarcă proiectul (o singură dată):
   ```bash
   git clone https://github.com/fgirtan/mac-deck.git ~/mac-deck
   ```
2. Pornește serverul:
   ```bash
   cd ~/mac-deck && python3 -m macdeck
   ```
3. În Terminal apar adresa pentru iPhone și **codul de asociere** (6 cifre).

Mai simplu: în Finder, dă **dublu-click pe `Porneste Mac Deck.command`** din folderul `mac-deck`. Se deschide Terminal cu serverul pornit, iar după 2 secunde configuratorul se deschide în browser. Fereastra Terminal trebuie să rămână deschisă cât folosești deck-ul.

### Dacă `localhost` nu se găsește

- Verifică starea și ultimele linii din jurnal:
  ```bash
  cd ~/mac-deck && python3 -m macdeck --status
  ```
- Dacă ai activat pornirea automată înainte de 10 noiembrie și proiectul e în **Documents**, **Desktop** sau **Downloads**, reactivează pornirea automată, cu dublu-click pe `Pornire automata la login.command`. Versiunea nouă copiază serverul în `~/.macdeck/app`, unde macOS îl lasă să ruleze în fundal.

- Serverul trebuie să **ruleze**: în Terminal trebuie să vezi caseta „Mac Deck pornit”. Dacă ai închis fereastra Terminal sau ai apăsat Ctrl+C, pornește-l din nou.
- `localhost` funcționează **doar pe Mac**. Pe iPhone folosește adresa `.local` sau IP-ul afișat în Terminal.
- Încearcă și `http://127.0.0.1:8765/config`.
- Dacă Terminal afișează `Address already in use`, portul e ocupat (de ex. de prototipul vechi `deck_test.py`). Află ce îl ocupă cu `lsof -i :8765`, apoi închide procesul cu `kill <PID>`.

### Pornire automată (recomandat)

Ca să nu mai pornești nimic manual, dă **dublu-click pe `Pornire automata la login.command`**. Alternativ, folosește configuratorul → **📱 iPhone → Activează pornirea automată**.

- Serverul pornește singur la fiecare login, rulează în fundal, fără fereastră Terminal, și repornește singur dacă se oprește.
- Pe iPhone deschizi deck-ul direct de pe ecranul principal; telefonul rămâne asociat.
- Adresele pentru iPhone și codul de asociere sunt în configurator → **📱 iPhone**.
- În fundal, macOS atribuie permisiunile lui **Python**, nu lui Terminal. Adaugă Python în *System Settings → Privacy & Security → Accessibility*: calea exactă e afișată la instalare și în fereastra 📱 iPhone.
- Oprire: dublu-click pe `Opreste pornirea automata.command`.
- După `git pull`, repornește serverul:
  ```bash
  python3 -m macdeck --restart
  ```
- Jurnal: `~/.macdeck/macdeck.log`.

### Indicatorul din bara de sus

Odată cu pornirea automată apare în bara de sus a Mac-ului, lângă ceas, iconița Mac Deck (o grilă). Dacă serverul e oprit, iconița devine un triunghi de avertizare. Din meniul ei:

- vezi dacă serverul rulează, câte telefoane sunt conectate, codul de asociere și IP-ul Mac-ului;
- **Pornește / Repornește / Oprește serverul** (oprit rămâne până la următorul login sau până apeși Pornește);
- **Deschide configuratorul**, **Copiază adresa pentru iPhone**, **Caută actualizări**, **Deschide jurnalul**.

Dacă l-ai închis din meniu, revine la următorul login sau cu `python3 -m macdeck --menubar`. Din Terminal ai și `--start` și `--stop`.

### Când se schimbă IP-ul Mac-ului

Serverul observă singur schimbarea (în cel mult 30 de secunde) și reface certificatul și adresele, fără repornire. Telefonul se conectează mai departe dacă folosește adresa cu numele Mac-ului (`https://<nume-mac>.local:8766`). Dacă l-ai adăugat pe ecranul principal din adresa cu IP, configuratorul → **📱 iPhone** te avertizează. Ai două soluții:
- pe iPhone, în Safari, deschide adresa cu `.local`, apoi Share → Add to Home Screen și șterge iconița veche;
- sau fixează IP-ul Mac-ului: *System Settings → Wi-Fi → Details* (lângă rețeaua ta) → *TCP/IP* → *Configure IPv4*: **Using DHCP with manual address** și scrie IP-ul actual. Tot acolo, *Private Wi-Fi address* pe **Fixed** sau **Off**, ca router-ul să recunoască mereu Mac-ul.

Pentru actualizări: `cd ~/mac-deck && git pull`, apoi repornește serverul (Ctrl+C și din nou comanda de mai sus).

### Permisiuni și pregătire (o singură dată)

La primele folosiri, macOS cere permisiuni pentru **Terminal** (sau aplicația din care rulezi serverul). Acceptă-le. Configuratorul → **Diagnostic** are butoane de test pentru fiecare.

| Ce | Unde | Pentru |
|---|---|---|
| **Automation → Google Chrome** | apare automat | site-uri, tab-uri, Spotify Web, Meet, analiză SEO |
| **Allow JavaScript from Apple Events** | în Chrome: **View → Developer → Allow JavaScript from Apple Events** | piesa curentă și controalele Spotify, starea și controalele din Meet |
| **Accessibility** | System Settings → Privacy & Security → Accessibility → adaugă **Terminal** | scurtături de tastatură, Claude, snippets, MeetGeek, Screaming Frog, ferestre, blocare, insigne din Dock |
| **Automation → System Events** | apare automat | la fel ca mai sus |
| **Conexiuni de rețea** | fereastra „Allow incoming connections” | ca iPhone-ul să ajungă la Mac |

Opționale, pentru funcții anume:

- **Următorul meeting:** Google Calendar → Settings → calendarul tău → *Integrate calendar* → **Secret address in iCal format**. Lipește adresa în configurator → Integrări.
- **Focus / Nu deranja:** în aplicația **Shortcuts** creează două shortcut-uri:
  - „Mac Deck Focus On”: acțiunea *Set Focus* → Do Not Disturb → **On**;
  - „Mac Deck Focus Off”: la fel, cu **Off**.
- **Ieșire audio** (AirPods / difuzoare / monitor): instalează utilitarul, cu [Homebrew](https://brew.sh):
  ```bash
  brew install switchaudio-osx
  ```
- **GPU și starea termică** în Activity Monitor: permite `powermetrics` fără parolă. Comanda o rulezi o singură dată și cere parola de administrator:
  ```bash
  echo "$USER ALL=(root) NOPASSWD: /usr/bin/powermetrics" | sudo tee /etc/sudoers.d/macdeck
  ```
- **Screaming Frog, crawl în fundal:** folosește linia de comandă din aplicație (necesită licența). Configurațiile salvate (*File → Configuration → Save As*) se adaugă în configurator → Pagini și liste.

## Instalare pe iPhone

1. iPhone-ul trebuie să fie pe **același Wi-Fi** cu Mac-ul.
2. În Safari deschide adresa `http://<nume-mac>.local:8765/setup`, afișată în Terminal. Pagina te ghidează pas cu pas:
   - descarci și instalezi certificatul Mac-ului (necesar pentru HTTPS, ca ecranul să rămână aprins);
   - îl activezi din **Settings → General → About → Certificate Trust Settings**;
   - deschizi deck-ul la `https://<nume-mac>.local:8766` și introduci codul de asociere;
   - **Share → Add to Home Screen**.
3. Recomandat: **Auto-Lock → Never** și **Portrait Orientation Lock** oprit.

### Fără cod de asociere

Ca să nu mai introduci codul niciodată, dezactivează-l. Ai două variante:

```bash
python3 -m macdeck --no-code
```

sau configuratorul → **📱 iPhone** → **Fără cod de asociere în rețeaua locală**.

Orice dispozitiv din rețeaua locală (același Wi-Fi, inclusiv prin IPv6) folosește atunci deck-ul direct; din internet nu e accesibil, iar configuratorul rămâne doar pe Mac. Recomandat pe rețeaua de acasă. Ca să reactivezi codul: `python3 -m macdeck --require-code`. Codul rămâne afișat în configurator și în indicatorul din bara de sus, pentru cazul rar în care un telefon îl cere totuși.

### Aplicația de pe ecranul principal (PWA)

Deck-ul e o aplicație web instalabilă:
- se deschide pe tot ecranul, cu iconiță și ecran de pornire negru;
- se deschide instant, pentru că are fișierele în cache;
- se actualizează singură: după o actualizare a Mac-ului, telefonul se reîncarcă singur cu versiunea nouă;
- când Mac-ul e oprit sau ești pe altă rețea, arată ultimele butoane estompate, cu „Mac-ul nu răspunde · se reconectează…”, și se conectează singură când Mac-ul revine.

Ca să meargă și partea offline, adaug-o pe ecranul principal din adresa **https** (`https://<nume-mac>.local:8766`), după ce ai instalat certificatul. iOS ține aplicațiile de pe ecranul principal separat de Safari, așa că la prima deschidere din iconiță introduci încă o dată codul de asociere.

## Configurator

Cu serverul pornit, deschide pe Mac **http://localhost:8765/config**. Pagina se deschide doar de pe Mac: telefonul și alte dispozitive din rețea nu au acces.

- **Seturi:** tab-uri sus. Le adaugi, redenumești, muți la stânga/dreapta sau le ștergi.
- **Grila:**
  - click pe un buton ca să-l editezi;
  - click pe un loc gol (`+`) ca să adaugi unul;
  - trage un buton peste altul ca să le schimbi locul, sau peste un tab ca să-l muți în alt set.
- **Editorul butonului** (panoul din dreapta):
  - **Nume** afișat pe buton.
  - **Iconiță:** automată (logo-ul aplicației sau favicon-ul site-ului), logo-ul altei aplicații, favicon-ul altui site, iconiță liniară verde, emoji sau imagine încărcată de tine.
  - **Acțiune la apăsare:** vezi tabelul de mai jos.
  - **Apăsare lungă:** o a doua acțiune, opțională, cu mesajul afișat pe telefon.
  - **Pagină dedicată** deschisă pe iPhone și **starea afișată** pe buton.
  - **▶ Testează** rulează acțiunea pe Mac, fără telefon.
- **Salvare automată:** fiecare modificare se salvează și ajunge pe iPhone în aproximativ o secundă. **↶ Anulează** (sau ⌘Z) revine la versiunea anterioară.
- **Setări:** dimensiunea grilei, minutele până la modul repaus, sunet și vibrație.
- **Export / Import:** backup pentru configurație, ca fișier JSON.
- **Previzualizare:** deck-ul exact cum apare pe iPhone; arată setul pe care îl editezi.

### Tipuri de acțiuni

| Tip | Ce face |
|---|---|
| Deschide aplicație | `open -a`: deschide sau aduce în față aplicația |
| Site în Chrome | deschide adresa; dacă un tab o conține deja, sare la el |
| Site în browserul implicit | `open URL` |
| Fereastră Chrome cu profil | Chrome cu profilul unui cont (ex. fgirtan@gmail.com) |
| Scurtătură de tastatură | ex. `cmd+shift+f`, `` ctrl+` ``, opțional către o anumită aplicație. Necesită permisiunea Accessibility. |
| Claude + prompt | unul sau mai multe prompturi la alegere. Trimiterea automată vine în etapa 4. |
| Shortcut | rulează un shortcut din aplicația Shortcuts |
| AppleScript / Comandă shell | orice script, pentru cazuri speciale |
| Blochează Mac / Stinge ecranul / Screenshot / Ține treaz | controale de sistem |

Celelalte tab-uri ale configuratorului:
- **Pagini și liste:**
  - listele Claude (Pinned / Artefacte, cu prompt opțional);
  - snippets și șabloanele pentru prompt vocal;
  - instrumentele SEO;
  - configurațiile Screaming Frog;
  - numele butoanelor MeetGeek;
  - duratele Pomodoro.
- **Integrări și profiluri:**
  - Claude: scurtăturile și pauzele automatizării;
  - adresa iCal a calendarului;
  - shortcut-urile de Focus;
  - profilurile Birou / Acasă.
- **Diagnostic:**
  - lista butoanelor și meniurilor unei aplicații, ca să ajustezi MeetGeek / Screaming Frog;
  - teste rapide de permisiuni.

Configurația se află în `~/.macdeck/config.json` și poate fi editată și manual. Modificările din fișier se preiau automat. La actualizarea proiectului, configurația existentă primește automat butoanele noi, iar modificările tale se păstrează.

## Comutare automată după aplicația activă

Când schimbi aplicația pe Mac, deck-ul se schimbă singur:

- **Aplicații și site-uri cu pagină dedicată** (Spotify, Claude, Screaming Frog, MeetGeek, Activity Monitor etc.): se deschide pagina lor. Pentru site-uri contează tab-ul activ din Chrome.
- **Orice altă aplicație:** creezi un set cu butoanele ei (de ex. scurtături pentru VS Code, Figma sau Google Docs). Apoi, în configurator → Butoane, sub numele setului, completezi **„Afișează automat acest set când e activă aplicația”** (ex. `Visual Studio Code` sau `docs.google.com`). Deck-ul sare pe acel set când aplicația e în față.
- **Aplicațiile fără pagină sau set:** deck-ul revine unde erai înainte.

Comportamentul se poate opri din configurator → **Setări**, la nivel general, sau pe fiecare buton (bifa „Deschide pagina automat…”). Google Meet se deschide doar când ești într-un apel, nu și pe pagina de start Meet.

## Ce face fiecare pagină

| Pagină | Conținut |
|---|---|
| **Spotify** | coperta și piesa curentă, ⏮ ⏯ ⏭, căutare (rezultatele se deschid pe Mac). Pe grilă, butonul arată coperta; apăsare lungă = play/pauză. |
| **Google Meet** | microfon, cameră, mână ridicată, subtitrări, chat, participanți, prezentare, ieșire, cu starea afișată. Se deschide singură când intri într-un apel. |
| **Activity Monitor** | grafice live pentru CPU, memorie, rețea, disc; baterie, GPU, starea termică; top 5 procese după CPU sau memorie. Tap pe un proces propriu = închidere (cu confirmare). |
| **Claude** | tab-urile Pinned și Artefacte. Tap = deschide elementul (și trimite promptul, dacă are unul); apăsare lungă = deschide fără prompt. |
| **Screaming Frog** | mod Spider / List, URL sau listă, configurație; Start / Pauză / Stop în fereastra aplicației; crawl în fundal cu progres și export CSV. |
| **MeetGeek** | buton mare de înregistrare cu stare. |
| **Prompt vocal** | dictezi cu 🎤 de pe tastatura iPhone și trimiți într-un chat nou în Claude, eventual cu un șablon. |
| **Snippets** | texte gata făcute, lipite în aplicația din față. |
| **Pomodoro** | 25/5 minute, cu notificare pe Mac; butonul de pe grilă arată timpul rămas. |
| **Analizează pagina** | tab-ul activ din Chrome → PageSpeed, Search Console, Rich Results, Schema, site:, Wayback. |
| **Ieșire audio** | lista dispozitivelor de ieșire; tap = comutare. |
| **Ferestre** | fereastra din față: stânga, dreapta, sus, jos, tot ecranul, centru, alt monitor. |
| **Num pad** | tastatură numerică pentru Mac: 0–9, + − × ÷ =, virgulă, Enter, ⌫, Tab, ← →, Esc. Trimite tastele numerice reale (recunoscute de Excel, Numbers, Sheets, Calculator) în aplicația din față; opțional, mereu către o aplicație anume. |
| **Notion weekly** | lista de task-uri din baza de date Notion „Săptămânal”, cu Status, Due date și Comentarii, recitită la 10 secunde cât timp e deschisă. Tap pe cerc = Status devine Done în Notion (tap din nou = revine la statusul de dinainte). Tap pe task = pop-up cu toate informațiile (proprietăți, conținutul paginii) și butoane de status. Swipe spre stânga pe un task = butoane pentru celelalte statusuri (Not started, BAcklog, In progress, Done). Apăsare lungă = deschide task-ul în Chrome pe Mac. **＋** = task nou (nume, status, termen Azi/Mâine/Luni sau o dată, comentariu), scris direct în Notion. Filtre deasupra listei: Toate, Azi (inclusiv întârziate), Întârziate, după status, Ascunde Done; filtrul ales rămâne ținut minte. Pe buton: câte task-uri mai sunt de făcut. Vezi mai jos cum se leagă. |

Pe grilă mai sunt:
- **Următorul meeting**: titlul și minutele rămase; tap = intri în Meet.
- **Pornește ziua**: macro configurabil, implicit Gmail, Calendar, Slack, Dashboard David și Raportul zilnic în Claude.
- **Focus**, **Mic mute**, **Crawl site curent**, **Ține treaz**: cu starea afișată pe buton.
- **Insigne** cu numărul de necitite: Gmail (din titlul tab-ului) și orice aplicație cu insignă în Dock (ex. Slack).
- **Profiluri** (Birou / Acasă): seturile pot fi afișate doar în anumite profiluri, comutate automat după program sau manual.

## Notion weekly: legarea cu Notion (o singură dată)

1. **Token:** pe [notion.so/profile/integrations](https://www.notion.so/profile/integrations) deschide integrarea ta sau creează una (**New integration**, tip **Internal**). La **Capabilities** bifează **Read content**, **Update content** și **Insert content** (ultima, pentru task-uri noi din telefon). Copiază **Internal Integration Secret** (începe cu `ntn_`).
2. **Acces:** în Notion, deschide baza de date **Săptămânal** → **•••** (dreapta sus) → **Connections** → adaugă integrarea.
3. **Configurator** → **Pagini și liste** → **Notion weekly**: lipește token-ul, apasă **Salvează token-ul**, apoi **Verifică conexiunea**. Trebuie să apară „✓ Bază de date: Săptămânal”.

Token-ul se salvează doar pe Mac, în `~/.macdeck/notion.json`. Nu intră în `config.json` (care ajunge și pe telefon) și nici în acest repo. Butonul **Notion weekly** apare pe primul set cu un loc liber; îl poți muta din configurator.

Notion nu poate anunța singur deck-ul când se schimbă ceva, așa că lista e recitită la fiecare 10 secunde cât timp e deschisă pe telefon (se poate schimba din configurator). Ce bifezi pe telefon ajunge în Notion imediat.

## Fișiere

```
macdeck/
  server.py     server HTTP/HTTPS, asociere, evenimente în timp real
  actions.py    acțiunile butoanelor
  system.py     volum, luminozitate (DisplayServices), comenzi
  icons.py      logo-uri din aplicațiile de pe Mac și favicon-uri
  certs.py      certificatul HTTPS local
  config.py     configurația implicită
  admin.py      configuratorul: validare, aplicații instalate, iconițe încărcate
  features.py   paginile dedicate și funcțiile live (Spotify, Meet, Claude, Screaming Frog, MeetGeek, timer…)
  chrome.py     tab-uri și JavaScript în Chrome
  uiauto.py     clipboard, clicuri pe butoane după nume, diagnostic (Accessibility)
  monitor.py    datele pentru Activity Monitor
  ics.py        următorul meeting din Google Calendar (iCal)
  notion.py     Notion weekly: lista de task-uri din Notion, Done, status, detalii
  web/          aplicația pentru iPhone (index.html, app.js, pages.js) și configuratorul (config.html, config.js)
~/.macdeck/     config.json, certificate, iconițe, telefoane asociate, notion.json (token-ul Notion)
```

Pentru testare pe alt sistem decât macOS: `MACDECK_SIM=1 python3 -m macdeck` (acțiunile sunt doar afișate).
