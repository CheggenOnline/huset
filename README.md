# Huset

[Felles dashboard for Homey Pro](https://cheggenonline.github.io/huset/), tilpasset iPhone. Åpne demoen for å prøve bryterne uten å koble til en Homey.

## På iPhone

1. Åpne [Huset](https://cheggenonline.github.io/huset/) i Safari og velg **Del → Legg til på Hjem-skjerm**.
2. Åpne Huset fra ikonet og velg **Koble til → Administrator**. Oppgi Homey-ID og en egen API-nøkkel for telefonen. Velg **Husk denne iPhonen** for å beholde tilkoblingen.
3. Opprett det felles oppsettet og velg innhold under tannhjulet. På en annen iPhone velger du **Medlem** og bruker samme Homey-ID med en egen nøkkel.

Opprett nøkler i [Homey Web App](https://my.homey.app/) under **Settings → API Keys**. Begge telefonene trenger tilgang til å vise og styre enheter og lese variabler. Administratoren må også kunne lagre oppsettet. Kryss av på hovedraden **Variables** (`homey.logic`) for skrivetilgang. **View Variables** alene gir bare lesetilgang. Tillat lesing av soner for å hente romnavn og velg Flow-tilganger hvis du bruker snarveier.

## Status og vær

Trekk ned øverst på dashboardet og slipp for å oppdatere status og vær. Innholdet følger fingeren. Hjulet øverst snurrer mens oppdateringen pågår. Huset fortsetter å hente enhetsstatus automatisk mens appen er åpen.

Trykk på værfeltet under hilsenen for å se inntil 12 timer fra [Homeys værvarsel](https://athombv.github.io/node-homey-api/HomeyAPIV3Local.ManagerWeather.html). Huset henter varselet hvert kvarter og bruker været for posisjonen i Homey. Ingen ny værtjeneste eller posisjon fra iPhonen trengs. Hvis timevarselet mangler, prøver Huset å hente været nå.

Vær krever lesetilgang til plassering (`homey.geolocation.readonly`) på hver telefon. Manglende værtilgang påvirker ikke resten av dashboardet. Hvis du trenger en ny nøkkel, kan du oppdatere den under **Innstillinger → Homey Pro → Endre tilkobling**.

## Drift

GitHub Pages publiserer filene fra roten av `main`. Det er ingen byggetrinn. Dashboardet lagres i tekstvariabelen `Huset_Dashboard_v1` på Homey. Appen kommuniserer med Homey over HTTPS. En installert nettapp kan lagre nøkkelen kryptert på telefonen. Tilgangen bestemmes av nøkkelen, uavhengig av hvilke kort som er synlige. Tilbakekall nøkkelen i Homey ved tap av en telefon.

Hold nøkler og hjemmeopplysninger utenfor repoet. Andre sider på samme GitHub Pages-domene kan dele nettleserlagring. Et eget repo gir separat versjonshistorikk og publisering, mens domenet fortsatt er felles.

Koden ble flyttet fra [webapps/huset](https://github.com/CheggenOnline/webapps/tree/71d5661712649ef8a8f939ef5e26667d85f7b87a/huset). Behold lagringsnavnene i `phone.js` og `homey.js` ved oppdateringer slik at gamle installasjoner kan finne sitt oppsett.

## Tilpass dashboardet

Som administrator åpner du **Innstillinger → Rediger oppsett**. Oppsettet er felles for begge telefonene.

1. Trykk **Legg til seksjon** øverst. Velg **Enheter**, **Flows**, **Moods**, **Musikk** eller **Oversikt hus**, skriv et navn og trykk **Legg til seksjon**. Den nye blokken legges nederst i oppsettet.
2. Trykk **Rediger** på blokken. Endre eventuelt navnet og velg innhold. For enheter, Flows og Moods kan du søke, bruke **Vis valgte** eller **Fjern alle valg** og trykke **Lagre valg**. Blyanten lar deg tilpasse et lagret kort. For musikk velger du høyttaler, spillelister og knapper og trykker **Lagre musikk**.
3. Flytt seksjonene med pilene. Trykk på navnet til en seksjon med kort for å endre rekkefølgen på kortene. Velg **Lagre rekkefølge** når du er ferdig. Spillelister flyttes under **Rediger** i den enkelte musikkseksjonen.

Du kan ha flere seksjoner av samme type. Et lys kan for eksempel vises i både «Stue» og «Favoritter». Lysstatusen er felles, mens kortnavn, symbol og plassering kan være forskjellige. Hver musikkseksjon har egne høyttalervalg, spillelister, festede Sonos-valg og knappekoblinger.

Tomme seksjoner vises bare under **Rediger oppsett**. Du kan fylle dem senere. Trykk **Slett** ved siden av **Rediger** og bekreft for å fjerne blokken fra begge telefonene. Kort i andre seksjoner og innholdet i Homey beholdes.

Velg **Flisstørrelse** når du lager eller redigerer en seksjon. **Kompakt**, **Standard** og **Stor** gjelder bare den blokken. For enheter kan du også velge **Følg standardvalget**, som følger **Appearance**. Store enhetsfliser bruker hele bredden på iPhone.

I **Enheter**, **Flows** og **Moods** gir **Mikro** fire fliser per rad og **Mini** tre. Begge størrelsene viser bare ikon og navn. Trykk på en bryter for å slå den av eller på, eller på en sensor for å se målingen. Fargene på bryterne viser hvilke som er på.

Enhetsseksjoner har **Vis sonefilter** under **Rediger oppsett → Rediger**. Slå av bryteren for å skjule raden med rom og vise alle enhetene i akkurat den seksjonen. Valget er på som standard og deles mellom telefonene.

## Oversikt hus

1. Velg **Innstillinger → Rediger oppsett → Legg til seksjon → Oversikt hus**. Gi seksjonen et navn og trykk **Legg til seksjon**.
2. Trykk **Rediger** på den nye blokken. Gi etasjen et navn og velg **Last opp plantegning**. Bruk helst en rett tegning med mørke vegger på hvit bakgrunn, i PNG eller JPEG. Et skjermbilde av én etasje fungerer hvis tegningen ligger i en PDF. I demoen kan du også velge **Prøv eksempel med fire rom**.
3. Trykk på tegningen eller en eksisterende markør. Velg **Sone eller rom i Homey**. Du kan endre navnet på kartet og velge hvilken måling som skal vises først i romvinduet. Trykk på antallet målinger og lys for å se hvilke enheter som følger med. Velg **Ferdig med rom**.
4. Velg **Kjeller** i etasjelisten for å legge til en kjeller. På en tom etasje endres navnet til **Kjeller**. Har etasjen allerede en tegning, får kjelleren en egen plass. Last opp kjellertegningen og marker rommene. Bruk **Legg til etasje** for flere etasjer. Nummereringen starter på **1. etasje** selv om du legger til kjelleren først. Avslutt med **Lagre husoversikt**. Å bytte tegning beholder markørenes relative plassering. Sjekk dem før lagring.
5. Bytt visning øverst på flisen. Velg **3D** for å åpne huset i fullskjerm.

I **Kart** og **Rom** kan du sveipe mot venstre for neste etasje og mot høyre for forrige. Etasjen følger fingeren mens du drar. Rekkefølgen følger etasjevelgeren øverst til venstre. Kjeller ligger til venstre for 1. etasje. Dra mot høyre fra 1. etasje for å se kjelleren. Ved 1× tar kartet bare imot sideveis sveip. Begynn utenfor kartet for å rulle på dashboardet eller trekke ned for å oppdatere. På et innzoomet kart flytter du tegningen ved å dra. Trykk på zoomtallet for å gå tilbake til 1×.

- **Kart** viser romnavn, temperatur når den finnes og antall tente lys i rommet. Trykk på markøren i rommet for å slå lyset av eller på. Hold inne for å få opp lysstyrken, eller bruk Skift + Enter på tastaturet. Dra glidebryteren og slipp for å sette samme nivå på de dimbare lysene.
- **Etasjer** er startfanen. Miniatyrbildene viser hvor lyset er på. På hver rad står temperaturen til venstre for antall tente lys av totalt antall lys. Har rommene ulik temperatur, vises laveste og høyeste verdi. Feltet er tomt hvis temperaturen mangler. Trykk på en etasje for å åpne kartet.
- **Rom** viser temperatur, luftfuktighet og antall tente lys for hvert rom i valgt etasje. Trykk på en rad for å åpne rommet.
- **3D** åpner automatisk i fullskjerm og viser etasjene over hverandre. Trykk på krysset øverst til høyre for å gå tilbake til dashboardet. Varme, gule områder og gule punkter viser hvor det er lys på. Dra sidelengs for å rotere og opp eller ned for å endre vinkelen. Bruk to fingre, musehjulet eller pluss og minus for å zoome. Når du har zoomet inn, kan du dra for å flytte huset og bruke pilene for å rotere. Trykk på zoomtallet for å tilbakestille visningen. Trykk på et rompunkt for å gå over til kartet med rommet markert.

I **Etasjer**, **Kart** og **3D** kommer gløden fra lampene du har plassert. Når du dimmer opp, blir lyset sterkere og brer seg lenger. Ved høy lysstyrke kan lysfeltene gli sammen. Lys uten egne lamper bruker rommarkøren og bidrar etter andel og dimmenivå. Et vanlig av/på-lys regnes som fullt tent når det er på. Lys med ukjent status gir ingen glød.

I **Rom** betyr en strek at en måling mangler. I **Etasjer** betyr en strek i lyskolonnen at ingen lys er koblet til etasjen. Et spørsmålstegn ved en lyspære betyr at lysstatusen er ukjent. Et plusstegn etter antallet betyr at noen lys mangler status. Hvert lys telles én gang i hustotalen, også når samme sone er markert flere steder.

Huset bruker sone-ID-en og tar med enheter som ligger direkte i den valgte sonen. Underliggende rom velges separat. Begge telefonene følger endringer ved neste statusoppdatering, også når en sone har fått nytt navn. Navnet på kartet kan du velge selv. Du kan koble til et tomt rom før du setter inn enhetene.

Bryteren for **Sensorer** ligger rett til venstre for **Kart** på øverste linje. Den er på som standard og huskes per husoversikt på denne telefonen. Den endrer bare visningen. I **Kart**, **Etasjer** og **3D** vises markeringene sammen med lysene. I **Rom** vises status ved romnavnet.

- **Svarte vegger** betyr at Huset ikke har registrert aktivitet i rommet. Rom uten målinger kan også ha svarte vegger.
- **Grønne vegger** viser at minst én bevegelses- eller tilstedeværelsessensor rapporterer aktivitet. Dør- og vinduskontakter påvirker ikke visningen.
- **Røde vegger** viser aktivitet når Heimdall er fullt eller delvis tilkoblet. Fargen gjelder alle rom med aktivitet, også om rommet er utelatt fra Heimdalls delvise overvåking. Den sier ingenting om sirenen er utløst.
- **Rødt rom** viser at Homey rapporterer utløst røyk-, brann- eller varmealarm i rommet. Rødfargen erstatter lysgløden i dette rommet. Trykk på varselet over kartet for å åpne etasjen.

**Heimdall-skjoldet** til høyre for **3D** vises også når sensorbryteren er av. Det er grått med en strek når alarmen er av, grønt med en hake når den er helt eller delvis armert, og rødt med et utropstegn når Heimdall melder utløst alarm. Et grått spørsmålstegn betyr at statusen er ukjent.

Huset leser status fra Heimdalls **Surveillance Mode Switch** i Homey, også når bryteren er utenfor planløsningen. Hvis Huset ikke kan bekrefte at Heimdall er tilkoblet, vises aktivitet med grønt. Status oppdateres sammen med resten av dashboardet. Huset kan ikke koble alarmen inn eller ut her og sender ingen bakgrunnsvarsler.

Automatisk visning på lyskartet prioriterer temperatur når den er tilgjengelig. Lys omfatter enheter Homey har registrert som lys, også stikkontakter satt opp som lys. Ved direkte styring brukes tilgjengelige av/på-brytere og dimmere. Hvis et lys krever bekreftelse på en enhetsflis, gjelder det også på kartet.

Tidligere markører beholder målingene sine til du velger en sone. Du kan gå tilbake til **Velg målinger manuelt** for å bruke de tidligere valgene igjen.

Telefonen lager en forenklet strektegning og gir lange vannrette og loddrette streker høyde. Lysfeltene beregnes fra veggene og rompunktene. Grensene er omtrentlige, særlig ved åpne planløsninger og skrå vegger. Punktet viser status for den tilknyttede sonen. På kart med mange rom kan du zoome inn i forstørret visning eller finne rommet i romlisten.

Fjern adresse og annen privat tekst før opplasting. Huset behandler bildet i nettleseren. En forenklet tegning, etasje- og romnavn, markører, romgrenser, etikettplasseringer, lys-ID-er med lampeplasseringer, sone-ID-er og valgte sensorreferanser lagres i den delte Homey-variabelen. Alle med lesetilgang til den variabelen kan hente dette. Originalfilen, bildeinformasjon og måleverdier sendes ikke til GitHub eller lagres i variabelen. I demomodus lagres oppsettet bare lokalt. Hvis oppsettet blir for stort, beskjær tegningene eller bruk tegninger med færre detaljer.

### Romgrenser

1. Åpne **Innstillinger → Romgrenser** som administrator. Velg husoversikt hvis du har flere, og velg etasje og rom. Du kan også trykke i rommet på tegningen. Det blå feltet viser området som tilhører rommet.
2. Velg **Tegn grense** og trykk på hjørnene i rekkefølge rundt den gule markøren. Bruk 3–48 punkter. Den siste kanten lukkes automatisk. Med **+** kan du zoome inn og dra i tegningen.
3. **Fest** er på som standard. Når du legger til eller drar et punkt, blir det grønt hvis det fester seg til et hjørne, en veggende, et midtpunkt, en vegg eller en grense i et naborom. Tydelige vannrette og loddrette vegger fungerer best. Zoom inn for å skille punkter som ligger tett, eller slå av **Fest** for å tegne fritt.
4. Bruk **Angre** eller **Fjern hjørne** for å rette en feil. Trykk **Ferdig**. Du kan velge **Endre grense** og trykke på en kant for å sette inn et nytt hjørne.
5. Gjenta for andre rom og velg **Lagre endringer**. Lukker du menyen før du lagrer, forkastes endringene. Velg **Bruk automatisk grense** på et enkelt rom og lagre for å la Huset beregne feltet igjen.

Grensene styrer lysfeltene i Kart, Etasjer og 3D, og hvilke rom du kan treffe i 3D. I Kart styrer du fortsatt lysene med rommarkøren. Huset fyller inn ledige områder for rom uten egen grense. Tilordningen av lys og sensorer styres fortsatt av sonen i Homey.

### Flytt etiketter i Kart

1. Velg **Innstillinger → Romgrenser**, velg etasje og trykk **Flytt etikett**. Du kan flytte etiketter også i rom med automatisk grense.
2. Dra romnavn, temperatur og lysstatus samlet til ønsket sted. Du kan også velge et rom og trykke på et ledig sted. **Automatisk plassering** tilbakestiller den valgte etiketten. **Angre** tar tilbake siste endring.
3. Trykk **Ferdig → Lagre endringer**. Plasseringen deles med begge telefonene. På små skjermer kan Huset justere etiketten litt for å unngå overlapp eller holde den innenfor kartet.

Flyttingen påvirker bare visningen i **Kart**. Romgrenser, plassering i 3D og koblingen til Homey er uendret. Trykk på etiketten i kartet for å styre lyset eller hold inne for å dimme.

### Lyskilder

1. Åpne **Innstillinger → Lyskilder** som administrator. Velg etasje, rom og **Lys i Homey**. Et rom må være koblet til en Homey-sone med lys.
2. Trykk i det blå rommet én gang per lampe. Hvis én dimmer styrer seks spotter, velger du dimmeren og trykker på de seks stedene. Alle spottene følger dimmeren og teller samlet som ett lys i oversikten.
3. Dra en lampe for å flytte den. Markørene for valgt lys er gule. Trykk på en annen markør for å velge den. Bruk **Fjern lampe** eller **Angre** ved behov. Zoom inn med **+** for å plassere lamper tett.
4. Velg **Test glød** og dra glidebryteren. Testen simulerer alle lysene i valgt rom på telefonen. Lampene hjemme beholder innstillingene sine. Velg **Tilbake til plassering** for å fortsette.
5. Velg **Lagre endringer** for å dele plasseringene med begge telefonene. Du kan redigere flere rom før du lagrer.

Fjerner du siste lampe fra et lys, får det automatisk plassering ved rommarkøren igjen. Hvis du endrer romgrensene, vises lamper som havner utenfor rommet med rødt i redigeringen. Flytt dem inn i rommet. Bytter du Homey-sone for rommet, må du plassere lysene fra den nye sonen.

### Lys per sone

Åpne **Innstillinger → Lys per sone** som administrator. Velg en sone og angi en Homey Mood for **Lys på**, **Lys av** eller begge. Moods i sonen vises først. Velger du en Mood fra en annen sone, vil Homey styre enhetene som inngår i den stemningen. En Mood trenger ingen egen flis på dashboardet. Velg **Lagre valg** for å dele oppsettet med begge telefonene.

Når minst ett av de styrbare lysene i rommet er på, bruker et trykk på markøren i Kart valget for **Lys av**. Ellers brukes **Lys på**. Velg **Styr lys direkte** for å slå alle styrbare lys i rommet av eller på i stedet. Dette er standardvalget for begge retninger. Huset trenger kjent lysstatus for å avgjøre hvilken handling som passer.

Dimming bruker alltid lysenes dimmere. Hvis Homey avviser en valgt Mood, gir Huset beskjed. Du kan velge en annen Mood eller gå tilbake til direkte styring i menyen.

### Ved oppdatering

Åpne den oppdaterte versjonen på begge telefonene. Huset leser de eksisterende seksjonene i samme rekkefølge. Når oppsettet krever flere seksjoner, egne størrelser, en husoversikt, romgrenser, egne etikett- eller lampeplasseringer, skjulte sonefiltre eller Moods per sone, lagres det i nytt format i den samme Homey-variabelen. En eldre versjon kan ikke lese eller overskrive dette formatet. Lukk og åpne appen på nytt hvis en telefon fortsatt viser den gamle menyen.

### Hold inne en enhet

Hold inne en enhetsflis i omtrent et halvt sekund for å åpne detaljene midt på skjermen. Med tastatur kan du bruke **Skift + Enter**. Du kan se målinger, dimme lys og bruke knappene som er tilgjengelige for enheten. Et kort trykk fungerer som før. Tekstmarkering er slått av på dashboardet og i dette detaljvinduet. Du kan fortsatt kopiere og lime inn tekst i innstillingene.

For Apple TV legger du til selve Apple TV-en under **Rediger oppsett → Rediger** på en enhetsseksjon. Med [Apple TV & HomePod](https://homey.app/no-no/app/com.basmilius.apple/) kan kortet vise tittel, app, omslag og avspillingsstatus. Hvilke felt som vises, avhenger av hva strømmetjenesten og Homey deler. Omslaget hentes fra Homey. Når enheten spiller og støtter pause, sender **Pause** en egen pausekommando til den valgte enheten. Det krever rett til å styre enheter. Avspillingsinformasjon lagres ikke i det delte oppsettet.

### Virtuelle trykknapper

Velg **Rediger** på en enhetsseksjon under **Rediger oppsett**, søk etter knappens navn og velg **Lagre valg**. En trykknapp har ingen av/på-status. Ett trykk sender én aktivering til Homey i alle størrelser. Du kan slå på **Be om bekreftelse før bruk** med blyanten i enhetslisten. Huset viser knapper som Homey lar deg aktivere og som har en entydig knappfunksjon.

## Appearance

**Vis romnavn på kartet** er på som standard. Slå av bryteren og velg **Lagre utseende** for å vise bare temperatur og lys i **Kart** på begge telefonene. Varselsymboler vises fortsatt. Du kan trykke på verdiene for å styre lyset. **Rom** og **3D** beholder romnavnene.

Velg **Innstillinger → Appearance** for å endre standardvalget for enhetsseksjoner uten egen størrelse. Standardflisene viser rom, status og en egen bryter. Trykk på resten av flisen for å se detaljer. Velger du **Kompakt**, slår ett trykk på flisen enheten av eller på. Fargen viser status, og sensorer viser måleverdien. Bruk romfilteret til å skille mellom like navn. Under **Enhetsdetaljer** kan du justere dimbare lys uansett flisstørrelse.

Slå av **Vis overskrifter** for å skjule alle seksjonsnavn, inkludert den egendefinerte musikkoverskriften. Slå av **Vis velkomstseksjon** for å skjule hilsen, dato og værvarsel. Da stopper også oppdateringene av værvarselet. Du kan fortsatt bruke tannhjulet øverst. Velg **Lagre utseende** for å lagre valgene på begge telefonene.

## Moods

Administrator velger eksisterende stemninger fra Homey ved å trykke **Rediger** på en Moods-seksjon under **Rediger oppsett**. Trykk på en flis for å aktivere stemningen. Fargen er et kjennetegn du kan endre med blyanten. Den viser ikke om stemningen er aktiv.

Administrator trenger **Vis Moods** for å hente listen. Hver telefon som skal aktivere stemninger trenger **Still inn Moods**. Huset bruker [Homeys egne funksjoner for Moods](https://athombv.github.io/node-homey-api/HomeyAPIV3Local.ManagerMoods.html). Appen lagrer flisens ID, navn, rom, farge og innstillinger for bekreftelse. For **Lys per sone** lagres kun sone-ID og ID-ene til de valgte stemningene i Homey-variabelen.

## Velg høyttalere

Trykk på høyttalernavnet ved siden av **Spillelister** i minispilleren. «Kjøkken +2» betyr at Kjøkken og to andre høyttalere er valgt. På de smaleste skjermene vises spillelistene med et listeikon. Velg **Hovedhøyttaler** øverst. Valget lagres med en gang og bestemmer hvilken høyttaler som viser låtinfo og omslag. Å bytte hovedhøyttaler flytter ingen rom i Sonos. Hvis spilleren er skjult, kan administrator velge **Rediger** på en musikkseksjon under **Rediger oppsett** og velge den første høyttaleren der.

Administratorens valg er felles. Et medlem kan velge andre høyttalere på egen telefon og trykke **Bruk felles valg igjen** for å følge administratorens valg. Når telefonen husker tilkoblingen, husker den også medlemmets valg.

En egen Flow som er koblet til en knapp eller spilleliste, kjøres én gang og styrer rommene som er angitt i selve Flowen. Har du egne Flows, kan administrator velge **Bruk bare Flows** i listen over hovedhøyttalere.

## Volum

**Én høyttaler i listen**

Trykk på prosenttallet ved siden av høyttalernavnet for å vise en loddrett volumkontroll på raden. Dra opp eller ned og slipp. Kontrollens bevegelse er dempet, og et trykk på sporet alene endrer ingenting. Huset sender volumet til den ene høyttaleren når du slipper. Du kan også bruke piltastene. Trykk utenfor for å skjule kontrollen. En strek betyr at volumet er ukjent. Et nedtonet tall viser et volum som Homey bare lar deg lese.

**Valgt høyttaler eller gruppe**

Trykk på prosenttallet i musikkflisen for å åpne samme loddrette kontroll som på høyttalerradene. Når du slipper, venter Huset et halvt sekund og sender bare den siste verdien. Et ventehjul vises mens Homey behandler endringen. Både hovedkontrollen og enkelthøyttalerne er låst i mellomtiden.

Hovedvolumet er gjennomsnittet av høyttalerne som er valgt i Huset. Juster hver høyttaler først til du er fornøyd med balansen. Står Kjøkken på 20 % og TV-rom på 30 %, gir 40 % på hovedkontrollen henholdsvis 35 % og 45 %. Huset leser nivåene fra Homey før justeringen og bruker en egen volumkommando per høyttaler som trenger endring. Alle må kunne leses og styres.

Ved 0 eller 100 % justeres de andre høyttalerne så snittet blir riktig. Avrunding til hele prosent kan også gi små forskjeller. Når dette påvirker balansen, husker telefonen utgangspunktet lokalt for denne gruppen. Når det igjen er plass til forskjellene, gjenopprettes balansen hvis høyttalerne fortsatt rapporterer nivåene telefonen satte. Endrer du en høyttaler separat, tar neste justering utgangspunkt i de nye nivåene.

Pluss og minus kjører fortsatt egne Flows hvis du har valgt dem. Uten en tilknyttet Flow justerer knappen gruppesnittet med fem prosentpoeng. Kontroller hvilke rom som er valgt i Huset hvis du endrer gruppen i Sonos.

## Sonos gjennom Homey

1. Velg høyttalere fra [Sonos-appen i Homey](https://homey.app/no-no/app/com.sonos/) i minispilleren. Huset viser Sonos-lister automatisk når det gjenkjenner høyttalerne.
2. Under **Rediger oppsett** kan administrator trykke **Rediger** på en musikkseksjon, slå av eller på **Vis Sonos-lister og favoritter** og velge **Lagre musikk**. **Test Sonos** teller spillelister og favoritter på hovedhøyttaleren uten å starte avspilling.
3. Åpne **Spillelister** i minispilleren. Trykk på et navn for å spille på de valgte høyttalerne. Administrator kan trykke på stjernen for å feste valget øverst på begge telefonene.

Alle høyttalere står under hovedhøyttaleren. Raden for hovedhøyttaleren er grå. Trykk **Legg til i gruppe** på et annet rom. Huset bruker [Homeys gruppekort](https://homey.app/no-no/app/com.sonos/) for å legge akkurat den høyttaleren til i gruppen til hovedhøyttaleren. Knappen viser et ventehjul mens du venter og **Lagt til** når Homey har bekreftet. Menyen forblir åpen, så du kan legge til flere rom etter tur. Hvis Homey og Sonos bruker forskjellige navn, kan du bli bedt om å velge riktig spiller på raden.

Gruppering påvirker lyden for alle hjemme. Avspilling og sporskift styres fra hovedhøyttaleren. Frakoblede høyttalere og enheter uten Sonos-støtte kan ikke legges til. Bruk Sonos-appen for å ta rom ut av gruppen. Hvis gruppen endres utenfor Huset, kan du åpne menyen på nytt og legge til rommet igjen.

Listen hentes på nytt hver gang den åpnes. **Oppdater** henter den på nytt mens den er åpen. Søk filtrerer resultatene. Hvis du savner en liste, skriv inn navnet og trykk **Søk også i Sonos via Homey**. For en Spotify-liste kan du prøve å lagre den som favoritt i Sonos. Utvalget avhenger av hva Sonos-kortene i Homey returnerer.

**Vis Flows** gir lesetilgang til kortene. Gruppering og direkte avspilling bruker [runFlowCardAction](https://athombv.github.io/node-homey-api/HomeyAPIV3Local.ManagerFlow.html#runFlowCardAction) og krever **Flows** (`homey.flow`) på telefonen som sender kommandoen. Denne tilgangen gir også rett til å endre Flows. For å beholde mer begrensede rettigheter kan dere bruke egne, forhåndsvalgte Flows med **Start Flows**.

Huset bruker samme Homey-tilkobling som før. Sonos-valgene og avspillingskommandoene lagres ikke i dashboardet. Bare innstillingen og korte ID-er for festede valg deles i tillegg til det vanlige musikkoppsettet.

## Musikk og egne Flows

Velg **Rediger** på en musikkseksjon under **Rediger oppsett**. Under **Legg til spillelister** kan du søke opp vanlige og avanserte Flows som kan startes manuelt. Disse snarveiene kan kombineres med de automatiske Sonos-listene. Endre visningsnavn og flytt snarveiene med pilene.

Velg hver sin Flow for **Volum ned** og **Volum opp**. Velg **Lagre musikk**. Begge telefonene kan nå starte de valgte Flowene med ett trykk. Velg kun handlinger som er trygge å kjøre uten ekstra bekreftelse. En administrator trenger å kunne se Flows, og begge telefonene må kunne starte Flows.

Minispilleren kan vise låtinfo, omslag og volum når den valgte Homey-enheten rapporterer dette. Låtinfo hentes ved oppdatering av dashboardet. Forrige spor, avspilling/pause og neste spor bruker høyttalerens funksjoner hvis de finnes. Under **Avspillingsknapper** kan du overstyre hver av dem med en Flow. For midtknappen velger du da en Flow som veksler mellom avspilling og pause.

Uten høyttaler kan du fortsatt bruke spillelistene og knappene du har koblet til Flows. «Sist valgt her» viser bare listevalget på denne telefonen. En Flow kan ha blitt startet selv om høyttaleren ikke spiller. Demoen simulerer avspillingen uten lyd.
