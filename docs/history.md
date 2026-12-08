# History sources

Every historical fact the game states comes from a row on this page. Sources were read on Dec 7, 2026 (PT). Primary or contemporary sources are preferred; a lab card may simplify the wording but may not add facts. If a fact is not here, it is not in the game.

## Leg 1: the hobbyist board, 1978

- Ward Christensen and Randy Suess described their Computerized Bulletin Board System in "Hobbyist Computerized Bulletin Board," BYTE, November 1978, page 150 ([BYTE, Nov 1978, Internet Archive](https://archive.org/details/byte-magazine-1978-11-rescan)). From the article: the system was installed in a 30-day period, January 16 to February 16, 1978; it was announced at the February meeting of CACHE, the Chicago Area Computer Hobbyist's Exchange, where a poll asked how many people could call: "We expected perhaps five or ten, but 25 hands were raised!"; and it could send nulls after each carriage return for callers on Texas Instruments Silent 700 terminals.
- **Lab card lesson:** one phone line meant one caller at a time, so a popular board was a busy board.

## Leg 2: store and forward, 1984

- Tom Jennings, "FidoNet History and Operation," Feb 8, 1985 ([textfiles.com](http://textfiles.com/bbs/FIDONET/JENNINGS/HISTORY/fidohist.1.txt)). From the document: FidoNet was first tested with two nodes, Fido #1 in San Francisco and Fido #2 in Baltimore; this was "version 7 of Fido sometime in June 84 or so"; by August 1984 the node count approached 30; at the time of writing there were "about 160 Fidos in FidoNet".
- **Lab card lesson:** instead of calling every board yourself, boards called each other and passed the mail along, which made long distance cheaper.

## Leg 3: 9600 bit/s

- ITU-T Recommendation V.32 is the modem standard for 9600 bit/s full duplex on telephone lines; the earliest edition the ITU lists is 11/88 ([ITU-T V.32](https://www.itu.int/rec/T-REC-V.32)).

## Leg 4: the web's software is given away, 1993

- On 30 April 1993 CERN put the three components of its web software (the line-mode client, the server and the common code library) in the public domain, stating that "CERN relinquishes all intellectual property rights to this code" ([CERN, Licensing the Web](https://home.cern/science/computing/the-birth-of-the-web/licensing-web/)).

## Leg 5: the last modems

- ITU-T Recommendation V.34: up to 28,800 bit/s in its 09/94 edition and 33,600 bit/s in later editions ([ITU-T V.34](https://www.itu.int/rec/T-REC-V.34)).
- ITU-T Recommendation V.90: up to 56,000 bit/s downstream and up to 33,600 bit/s upstream; first edition 09/98 ([ITU-T V.90](https://www.itu.int/rec/T-REC-V.90)).

## Transfer-time arithmetic used in the game **[derived]**

Asynchronous serial characters in the game use one start bit, eight data bits and one stop bit, so each character costs 10 bits on the line. A link of B bit/s therefore moves B / 10 characters per second at best:

| link | characters per second | a 2,000-character newsletter |
|---|---|---|
| 300 bit/s | 30 | 67 s |
| 9,600 bit/s | 960 | 2.1 s |
| 28,800 bit/s | 2,880 | 0.7 s |

These are best-case figures with no retransmissions, protocol overhead or compression. Line-noise events in the game add retransmissions on top.

## Fiction

The player, the club, the newsletter and every board name are invented. Lab cards mark fiction with the word FICTION.
