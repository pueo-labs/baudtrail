# History sources

Every historical fact the game states comes from a row on this page. Sources were verified on Dec 7, Dec 8 and Dec 21, 2026 (PT). Primary or contemporary sources are preferred; a lab card may simplify the wording for a 40-column screen, but it may not add unsourced facts. If a fact is not here, it is not in the game.

Each row carries a stable ID (`H01` through `H16`). Automated checks verify that every lab card in `src/CARDS.TXT` cites a valid ID on this page. The build also compares numbers in each title and four body lines with its own row, ignoring URL targets. It treats V-series names and edition dates as whole values and converts K to thousands. H05 spells two minutes out. H07 uses the lab example of 2,000 characters at 10 bits each, rounded to the nearest second (20,000 / 300 gives 67 seconds and 20,000 / 9,600 gives 2). Card metadata, source labels and the meaning of a number still need human review.

## Leg 1: the hobbyist board, 1978

### H01: CBBS Chicago (1978)
- Ward Christensen and Randy Suess described their Computerized Bulletin Board System in "Hobbyist Computerized Bulletin Board," BYTE, November 1978, page 150 ([BYTE, Nov 1978, Internet Archive](https://archive.org/details/byte-magazine-1978-11-rescan)).
- Verified facts: installed over 30 days from January 16 to February 16, 1978; announced at the February meeting of CACHE, the Chicago Area Computer Hobbyist's Exchange, where a poll asked how many could call: "We expected perhaps five or ten, but 25 hands were raised!"; could send nulls after each carriage return for callers on Texas Instruments Silent 700 terminals.
- **Lab card lesson:** one phone line meant one caller at a time, so a popular board was a busy board.

### H02: XMODEM error-checking blocks (1977 to 1983)
- Larry Jordan, "XMODEM File Transfer Protocol," contemporary PC-TALK.III technical article ([textfiles.com](http://textfiles.com/programming/xmodem.txt)).
- Verified facts: the Ward Christensen XMODEM protocol detects telephone-line transmission errors and retransmits bad data automatically; the receiver starts the transfer by sending a Negative Acknowledge (NAK); the sender sends fixed 128-byte blocks followed by a checksum; the receiver compares checksums and sends ACK for a clean block or NAK to request retransmission of the last block.
- Ward Christensen, "MODEM Protocol Overview" (last revised 08/09/82), as reposted to Usenet in April 1985 ([TUHS archive](https://www.tuhs.org/Usenet/comp.sources.unix/1985-April/001117.html)). A repeat of the previously received block "should be considered OK, and only indicates that the receivers <ack> got glitched, and the sender re-transmitted". The `LABCALC` repair drill uses this rule.
- **Lab card lesson:** plain parity can flag a bad character, but block checksums with ACK and NAK let two computers repair line noise automatically.

### H03: Hayes Stack Smartmodem (1981)
- Hayes Microcomputer Products full-page announcement in BYTE, Vol. 6, No. 6 (June 1981), page 111 ([BYTE, June 1981, Internet Archive](https://archive.org/details/byte-magazine-1981-06)) and Vol. 6, No. 8 (August 1981), page 199 ([BYTE, Aug 1981, Internet Archive](https://archive.org/details/byte-magazine-1981-08)).
- Verified facts: Hayes introduced the 300-baud originate/answer Smartmodem in 1981, promoting it as "the most sophisticated 300-baud originate/answer modem you can buy" while keeping control simple from the computer side.
- **Lab card lesson:** smart modems let software dial, redial and hang up through commands on the serial line instead of a human holding a telephone handset.

### H13: TI Silent 700 thermal terminals and null padding (1978)
- Ward Christensen and Randy Suess, "Hobbyist Computerized Bulletin Board," BYTE, November 1978, page 150 ([BYTE, Nov 1978, Internet Archive](https://archive.org/details/byte-magazine-1978-11-rescan)).
- Verified facts: CBBS included a configurable option to send null characters after each carriage return to accommodate callers dialing in from Texas Instruments Silent 700 paper terminals.
- **Lab card lesson:** early bulletin boards had to respect the physical speed of paper-printing terminals, not just CRT screens.

## Leg 2: store and forward, 1984

### H04: FidoNet two-node test and rapid growth (1984 to 1985)
- Tom Jennings, "FidoNet History and Operation," Feb 8, 1985 ([textfiles.com](http://textfiles.com/bbs/FIDONET/JENNINGS/HISTORY/fidohist.1.txt)).
- Verified facts: FidoNet was first tested between Fido #1 in San Francisco and Fido #2 in Baltimore using "version 7 of Fido sometime in June 84 or so"; early version 7 lacked routing, retry control, error handling and cost accounting; by August 1984 the network approached 30 nodes; by February 1985 there were "about 160 Fidos in FidoNet".
- **Lab card lesson:** boards calling each other to forward batched mail made coast-to-coast messaging possible without calling every board yourself.

### H05: Routing and the 4:00 AM wrong-number lesson (1984 to 1985)
- Tom Jennings, "FidoNet History and Operation," Feb 8, 1985 ([textfiles.com](http://textfiles.com/bbs/FIDONET/JENNINGS/HISTORY/fidohist.1.txt)).
- Verified facts: when St. Louis reached six nodes, Fido #1 was placing separate calls for each until routing bundled them into one call; a bad number in the node list once caused calls "EVERY TWO MINUTES AT 4:00AM" to an unsuspecting household, prompting a verification rule because "FidoNet's telephone calls to send mail are costing someone money".
- **Lab card lesson:** routing saves toll calls, and accurate directories matter when unattended computers dial phone numbers at 4:00 AM.

### H06: The FidoNet node list (1985)
- Tom Jennings, "FidoNet History and Operation," Feb 8, 1985 ([textfiles.com](http://textfiles.com/bbs/FIDONET/JENNINGS/HISTORY/fidohist.1.txt)).
- Verified facts: the node list was a shared text file carrying each board's name, phone number, maximum baud rate ("1200 assumed otherwise") and hours of operation ("24 hrs assumed otherwise"), updated Friday evenings; sysops' voice phone numbers were kept private for troubleshooting.
- **Lab card lesson:** even a volunteer network needed a shared text directory of numbers, speeds and open hours to stay connected.

### H14: ITU-T V.22bis 2400 bit/s duplex standard (1988 edition)
- ITU-T Recommendation V.22bis ([ITU-T V.22bis](https://www.itu.int/rec/T-REC-V.22bis), edition 11/88).
- Verified facts: standardized 2400 bit/s full-duplex modems using frequency division on the general switched telephone network and 2-wire leased circuits.
- **Lab card lesson:** 2400 bit/s doubled 1200-baud throughput, making long text downloads and multi-node mail batches practical for everyday hobbyists.

## Leg 3: 9600 bit/s and error correction, 1988 to 1990

### H07: ITU-T V.32 9600 bit/s standard (1988)
- ITU-T Recommendation V.32 ([ITU-T V.32](https://www.itu.int/rec/T-REC-V.32)).
- Verified facts: defines a family of 2-wire duplex modems operating at data signalling rates of up to 9600 bit/s for use on the general switched telephone network; the earliest edition listed by the ITU is 11/88.
- **Lab card lesson:** jumping from 300 to 9600 bit/s cut raw newsletter transfer time by more than thirty times, turning long toll calls into quick bursts.

### H08: ITU-T V.42 error correction (1988)
- ITU-T Recommendation V.42 ([ITU-T V.42](https://www.itu.int/rec/T-REC-V.42)).
- Verified facts: defines error-correcting procedures for modems using asynchronous-to-synchronous conversion; earliest edition 11/88. Hardware-level error correction detects corrupted frames and retransmits them transparently inside the modem link.
- **Lab card lesson:** moving error correction into the modem itself meant noisy phone lines stopped spilling garbage onto the terminal screen.

### H09: ITU-T V.42bis data compression (1990)
- ITU-T Recommendation V.42bis ([ITU-T V.42bis](https://www.itu.int/rec/T-REC-V.42bis)).
- Verified facts: defines data compression procedures for modems using error-correction procedures, approved January 1990 (01/90). Compressing repeating text patterns lets plain text move faster than the raw bit rate of the phone line.
- **Lab card lesson:** plain-text newsletters compress well, so pairing V.42 error control with V.42bis compression squeezed extra speed out of every paid minute.

## Leg 4: the web opens up, 1993

### H10: CERN releases the web's software to the public domain (1993)
- CERN, "Licensing the Web" ([home.cern](https://home.cern/science/computing/the-birth-of-the-web/licensing-web/)) and CERN Document Server record ([CDS 1164399](https://cds.cern.ch/record/1164399)).
- Verified facts: on 30 April 1993 CERN put the three components of its World Wide Web software (the line-mode client, the server and the common code library) into the public domain, stating that "CERN relinquishes all intellectual property rights to this code".
- **Lab card lesson:** giving away the core web software without fees let schools, labs and hobbyists build servers and browsers everywhere.

### H11: NCSA Mosaic and the graphical web (1993)
- National Center for Supercomputing Applications, University of Illinois, NCSA Mosaic archive ([ncsa.illinois.edu](https://www.ncsa.illinois.edu/research/project-highlights/ncsa-mosaic/)).
- Verified facts: developed at NCSA at the University of Illinois, Mosaic version 1.0 brought navigation buttons (back, forward, home), bookmarks and a graphical interface that helped make the web approachable for everyday users.
- **Lab card lesson:** once browsers added buttons, bookmarks and pictures, a club newsletter was no longer just a plain-text file on a single board.

### H15: HTTP/0.9 and HTTP/1.0 (1990 to 1996)
- T. Berners-Lee, R. Fielding and H. Frystyk, RFC 1945, "Hypertext Transfer Protocol -- HTTP/1.0," May 1996 ([RFC 1945](https://www.rfc-editor.org/rfc/rfc1945.txt)).
- Verified facts: reflects common usage of the World-Wide Web global information initiative since 1990, documenting the transition from simple HTTP/0.9 `GET` requests to HTTP/1.0 requests and headers.
- An HTTP/0.9 Simple-Response is only the entity body, with no status line or headers; an HTTP/1.0 Full-Response begins with a Status-Line such as `HTTP/1.0 200 OK` (RFC 1945 sections 4.1, 6 and 6.1.1). The [1991 W3 description](https://www.w3.org/Protocols/HTTP/AsImplemented.html) adds that an error reply can be told from a good one only by reading its text.
- **Lab card lesson:** a tiny plain-text `GET` request let any computer fetch hypertext across the world without proprietary BBS menus.

## Leg 5: the last analog modems, 1994 to 2000

### H12: ITU-T V.34 and V.90 56k modems (1994 to 1998)
- ITU-T Recommendation V.34 ([ITU-T V.34](https://www.itu.int/rec/T-REC-V.34)) and ITU-T Recommendation V.90 ([ITU-T V.90](https://www.itu.int/rec/T-REC-V.90)).
- Verified facts: V.34 reached up to 28,800 bit/s in its 09/94 edition and 33,600 bit/s in later editions. V.90 (first edition 09/98) paired a digital modem at the provider with an analog modem at the caller for up to 56,000 bit/s downstream and up to 33,600 bit/s upstream.
- **Lab card lesson:** V.90 squeezed nearly the physical limit out of copper phone wires by downloading digitally from the provider, even though uploads stayed slower.

### H16: ITU-T V.92 enhancements to V.90 (2000)
- ITU-T Recommendation V.92, "Enhancements to Recommendation V.90" ([ITU-T V.92](https://www.itu.int/rec/T-REC-V.92), edition 11/00).
- Verified facts: standardized in November 2000 as the final major enhancement family to V.90 dial-up modems, with amendments in 07/01 and 03/02.
- **Lab card lesson:** V.92 marked the end of the dial-up standard era just as broadband began replacing telephone modems in schools and homes.

## Transfer-time arithmetic used in the game **[derived]**

Asynchronous serial characters in the game use one start bit, eight data bits and one stop bit (8N1), so each character costs 10 bits on the line. A link of B bit/s moves B / 10 characters per second at best:

| link | characters per second | a 2,000-character newsletter |
|---|---|---|
| 300 bit/s | 30 | 67 s |
| 1,200 bit/s | 120 | 16.7 s |
| 2,400 bit/s (V.22bis) | 240 | 8.3 s |
| 9,600 bit/s (V.32) | 960 | 2.1 s |
| 28,800 bit/s (V.34) | 2,880 | 0.7 s |
| 33,600 bit/s (V.34 / V.90 upstream) | 3,360 | 0.6 s |
| 56,000 bit/s (V.90 downstream) | 5,600 | 0.4 s |

These are best-case figures with no retransmissions, protocol overhead or compression. Line-noise events in the game add retransmissions on top, while V.42bis compression reduces effective character volume for plain text.

## Fiction

The player, the club (Creekside High Computer Club), the three student roles, the newsletter (`CLUB.TXT`), every board name, phone number, hub message and incident character are invented. Lab cards and setup screens mark invented elements with the word FICTION.

## Narrative sources

Keep one entry per reviewed line with its file, one-based line number, source and exact screen text. Join two sources with + when both apply. A changed or moved line needs a fresh review. The checker compares numbers with the cited rows and flags unlisted years from 1975 through 2000 outside the story headings marked (FICTION). New undated prose still needs a reader to identify historical claims.

FICTION pins invented dates in jokes, endings and the newsletter. MODEL pins simulated connection readouts, game items and numbered shop tips. For example, the Pacific ISP speed is one simulated connection, not the V.90 ceiling. These entries guard against edits without treating gameplay values as sourced facts.

```text
EVENTS.TXT 21 H13 THEIR SILENT 700 NEEDS NULLS AFTER EACH
EVENTS.TXT 22 H13 LINE. A NULL IS A BYTE OF NOTHING.
EVENTS.TXT 88 H05 THE 4 AM TYPO
EVENTS.TXT 89 H05 A NODE LIST TYPO MAKES EVERY MODEM CALL
EVENTS.TXT 90 H05 WALT AT 4 AM. WALT IS NOT A COMPUTER.
EVENTS.TXT 123 H05 SIX ST LOUIS BOARDS WANT THE NEWSLETTER
EVENTS.TXT 124 H05 KENJI CAN SEND IT ON AS ONE BUNDLE.
EVENTS.TXT 157 H06 YOUR MODEM ASSUMES 1200. THEIRS SPEAKS
EVENTS.TXT 158 H07 300. NEITHER ONE IS LISTENING.
EVENTS.TXT 176 MODEL HANG UP AND USE *70 NEXT TIME
EVENTS.TXT 209 FICTION 1978. WITNESSES NOW SWEAR IN ON IT.
EVENTS.TXT 226 H09 PACKING CAN SEND THEM AS A SHORT CODE.
EVENTS.TXT 276 H11 THE WHOLE DORM IS DOWNLOADING MOSAIC.
EVENTS.TXT 295 H10 SHOW THE APRIL 1993 CERN NOTICE
EVENTS.TXT 310 H15 HTTP/0.9 IS ONE LINE. YOU GET THE PAGE
EVENTS.TXT 311 H15 AND IT HANGS UP. IT NEVER SAYS HELLO.
EVENTS.TXT 344 H12 THE ISP HAS A DIGITAL LINE AND AN OLD
EVENTS.TXT 345 H12 ANALOG POOL. GREG ANSWERS THE OLD ONE.
EVENTS.TXT 346 H12 DIAL THE DIGITAL LINE FOR V.90
EVENTS.TXT 395 H12 V.90 GETS FILES AT 56K. IT SENDS SLOWER
EVENTS.TXT 411 FICTION STORED UNTIL THE YEAR 2000
EVENTS.TXT 412 FICTION A SYSOP WILL STORE THE FILE UNTIL 2000.
EVENTS.TXT 419 FICTION YOU GOT A RECEIPT. IT EXPIRES IN 1999.
STORY.TXT 43 H10 CERN GAVE THE WEB SOFTWARE AWAY. DEVON
STORY.TXT 128 FICTION CREEKSIDE COMPUTER CLUB - ISSUE 1 1978
STORY.TXT 154 FICTION SHE SAID SO IN 1978. NOW TERRY ASKS.
STORY.TXT 164 FICTION BUT THE STATE SAWED THE CHAIR IN 1993.
STORY.TXT 226 FICTION 1984. HE HAS NOW RETIRED.
PAGES.TXT 3 MODEL CBBS-STYLE MSG #42 (300 BAUD)
PAGES.TXT 10 MODEL FIDONET MAIL SESSION NET 115
PAGES.TXT 11 H05 > NETMAIL PACKET QUEUED FOR 4AM RUN.
PAGES.TXT 17 H07+H08 ROCKY BACKBONE 9600/V.42 NODE
PAGES.TXT 18 MODEL > CRC-16 CHECK OK. TRUNK CLEAN.
PAGES.TXT 24 H15 > GET /CLUB.HTML       (HTTP/0.9)
PAGES.TXT 26 H15 [CLOSED] NO STATUS LINE IN 0.9 REPLIES
PAGES.TXT 27 H15 (1.0 STARTS WITH - HTTP/1.0 200 OK)
PAGES.TXT 31 MODEL PACIFIC ISP PPP - 53333 DN / 33600 UP
PAGES.TXT 38 H15 > GET /CLUB.HTML       (HTTP/0.9)
PAGES.TXT 40 H15 [CLOSED] NO STATUS LINE IN 0.9 REPLIES
PAGES.TXT 41 H15 (1.0 STARTS WITH - HTTP/1.0 200 OK)
PAGES.TXT 53 MODEL 3. BUY XMODEM HAYES AT V.32 AND V.42!
PAGES.TXT 72 H07 LESSON - 300 BAUD TAKES 67S PLUS EVERY
PAGES.TXT 73 H09 REDIAL. FAST MODEMS AND V.42BIS HELP.
PAGES.TXT 79 MODEL HAYES REDIALS FOR YOU. *70 STOPS CALL
PAGES.TXT 80 MODEL WAITING.
PAGES.TXT 86 H02 LESSON - A CHECKSUM ONLY FINDS DAMAGE.
PAGES.TXT 87 H02 A CLEAN RESEND REPAIRS IT.
PAGES.TXT 95 H12 PEAK DIAL-UP (V.90 56K)
```
