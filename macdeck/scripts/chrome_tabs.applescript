-- Listează tab-urile Chrome: o linie per tab, "activ<TAB>url<TAB>titlu".
-- Primul tab marcat cu 1 e tab-ul activ al ferestrei din față.
-- Cere totul dintr-o dată (3 cereri către Chrome în loc de 2 pe fiecare tab),
-- ca să nu încetinească Chrome-ul când sunt multe tab-uri deschise.
on run argv
	if application "Google Chrome" is not running then return ""
	tell application "Google Chrome"
		if (count of windows) is 0 then return ""
		set us to URL of every tab of every window
		set ts to title of every tab of every window
		set ais to active tab index of every window
	end tell
	set lns to {}
	repeat with wi from 1 to count of us
		set wu to item wi of us
		set wt to item wi of ts
		set ai to item wi of ais
		repeat with ti from 1 to count of wu
			set flag to "0"
			if wi is 1 and ti is ai then set flag to "1"
			set end of lns to flag & tab & (item ti of wu) & tab & (item ti of wt)
		end repeat
	end repeat
	set AppleScript's text item delimiters to linefeed
	set out to lns as text
	set AppleScript's text item delimiters to ""
	return out
end run
