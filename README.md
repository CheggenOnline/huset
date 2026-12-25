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

## Musikk

Som administrator velger du **Innstillinger → Musikk**. Gi seksjonen et navn og velg eventuelt en høyttaler. Under **Legg til spillelister** kan du søke opp vanlige og avanserte Flows som kan startes manuelt. Velg én Flow per spilleliste. Endre visningsnavn og flytt listene med pilene.

Velg hver sin Flow for **Volum ned** og **Volum opp**. Velg **Lagre musikk**. Begge telefonene kan nå starte de valgte Flowene med ett trykk. Velg kun handlinger som er trygge å kjøre uten ekstra bekreftelse. En administrator trenger å kunne se Flows, og begge telefonene må kunne starte Flows.

Minispilleren kan vise låtinfo, omslag og volum når den valgte Homey-enheten rapporterer dette. Låtinfo hentes ved oppdatering av dashboardet. Forrige spor, avspilling/pause og neste spor bruker høyttalerens funksjoner hvis de finnes. Under **Avspillingsknapper** kan du overstyre hver av dem med en Flow. For midtknappen velger du da en Flow som veksler mellom avspilling og pause.

Uten høyttaler kan du fortsatt bruke spillelistene og knappene du har koblet til Flows. «Sist valgt her» viser bare listevalget på denne telefonen. En Flow kan ha blitt startet selv om høyttaleren ikke spiller. Demoen simulerer avspillingen uten lyd.
