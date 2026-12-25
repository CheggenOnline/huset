# Huset

[Felles dashboard for Homey Pro](https://cheggenonline.github.io/huset/), tilpasset iPhone. Åpne demoen for å prøve bryterne uten å koble til en Homey.

## På iPhone

1. Åpne [Huset](https://cheggenonline.github.io/huset/) i Safari og velg **Del → Legg til på Hjem-skjerm**.
2. Åpne Huset fra ikonet og velg **Koble til → Administrator**. Oppgi Homey-ID og en egen API-nøkkel for telefonen. Velg **Husk denne iPhonen** for å beholde tilkoblingen.
3. Opprett det felles oppsettet og velg enheter. På en annen iPhone velger du **Medlem** og bruker samme Homey-ID med en egen nøkkel.

Opprett nøkler i [Homey Web App](https://my.homey.app/) under **Settings → API Keys**. Begge telefonene trenger tilgang til å vise og styre enheter og lese variabler. Administratoren må også kunne lagre oppsettet. Kryss av på hovedraden **Variables** (`homey.logic`) for skrivetilgang. **View Variables** alene gir bare lesetilgang. Tillat lesing av soner for å hente romnavn og velg Flow-tilganger hvis du bruker snarveier.

## Drift

GitHub Pages publiserer filene fra roten av `main`. Det er ingen byggetrinn. Dashboardet lagres i tekstvariabelen `Huset_Dashboard_v1` på Homey. Appen kommuniserer med Homey over HTTPS. En installert nettapp kan lagre nøkkelen kryptert på telefonen. Tilgangen bestemmes av nøkkelen, uavhengig av hvilke kort som er synlige. Tilbakekall nøkkelen i Homey ved tap av en telefon.

Hold nøkler og hjemmeopplysninger utenfor repoet. Andre sider på samme GitHub Pages-domene kan dele nettleserlagring. Et eget repo gir separat versjonshistorikk og publisering, mens domenet fortsatt er felles.

Koden ble flyttet fra [webapps/huset](https://github.com/CheggenOnline/webapps/tree/71d5661712649ef8a8f939ef5e26667d85f7b87a/huset). Behold lagringsnavnene i `phone.js` og `homey.js` ved oppdateringer slik at gamle installasjoner kan finne sitt oppsett.

## Enheter

Trykk hvor som helst på en bryterflis for å slå enheten av eller på. Gult ikon betyr at lyset er på. Andre enheter som er på, har blått ikon. Sensorer viser måleverdien. Bruk romfilteret til å skille mellom like navn. Under **Innstillinger → Enhetsdetaljer** finner du status og lysstyrke for dimbare lys. Eventuelle bekreftelser du har valgt per bryter gjelder fortsatt.

## Sonos gjennom Homey

1. Velg **Innstillinger → Musikk** som administrator. Velg en høyttaler fra [Sonos-appen i Homey](https://homey.app/no-no/app/com.sonos/).
2. Trykk på **Test Sonos**. Testen teller spillelister og favoritter som Homey tilbyr for høyttaleren. Den starter ingen musikk og lagrer ingen endringer.
3. Velg **Vis Sonos-lister og favoritter** og trykk **Lagre musikk**. Valget deles med begge telefonene. Når Huset gjenkjenner en Sonos-høyttaler, er dette forhåndsvalgt.
4. Åpne **Spillelister** i minispilleren. Trykk på et navn for å spille på den valgte høyttaleren. Administrator kan trykke på stjernen for å feste valget øverst på begge telefonene.

Listen hentes på nytt hver gang den åpnes. **Oppdater** henter den på nytt mens den er åpen. Søk filtrerer resultatene. Hvis du savner en liste, skriv inn navnet og trykk **Søk også i Sonos via Homey**. For en Spotify-liste kan du prøve å lagre den som favoritt i Sonos. Utvalget avhenger av hva Sonos-kortene i Homey returnerer.

**Vis Flows** gir lesetilgang til kortene. Direkte avspilling bruker [runFlowCardAction](https://athombv.github.io/node-homey-api/HomeyAPIV3Local.ManagerFlow.html#runFlowCardAction) og krever **Flows** (`homey.flow`) på telefonen som sender kommandoen. Denne tilgangen gir også rett til å endre Flows. For å beholde mer begrensede rettigheter kan dere bruke egne, forhåndsvalgte Flows med **Start Flows**.

Huset bruker samme Homey-tilkobling som før. Sonos-valgene og avspillingskommandoene lagres ikke i dashboardet. Bare innstillingen og korte ID-er for festede valg deles i tillegg til det vanlige musikkoppsettet.

## Musikk og egne Flows

Under **Innstillinger → Musikk → Legg til spillelister** kan du søke opp vanlige og avanserte Flows som kan startes manuelt. Disse snarveiene kan kombineres med de automatiske Sonos-listene. Endre visningsnavn og flytt snarveiene med pilene.

Velg hver sin Flow for **Volum ned** og **Volum opp**. Velg **Lagre musikk**. Begge telefonene kan nå starte de valgte Flowene med ett trykk. Velg kun handlinger som er trygge å kjøre uten ekstra bekreftelse. En administrator trenger å kunne se Flows, og begge telefonene må kunne starte Flows.

Minispilleren kan vise låtinfo, omslag og volum når den valgte Homey-enheten rapporterer dette. Låtinfo hentes ved oppdatering av dashboardet. Forrige spor, avspilling/pause og neste spor bruker høyttalerens funksjoner hvis de finnes. Under **Avspillingsknapper** kan du overstyre hver av dem med en Flow. For midtknappen velger du da en Flow som veksler mellom avspilling og pause.

Uten høyttaler kan du fortsatt bruke spillelistene og knappene du har koblet til Flows. «Sist valgt her» viser bare listevalget på denne telefonen. En Flow kan ha blitt startet selv om høyttaleren ikke spiller. Demoen simulerer avspillingen uten lyd.
