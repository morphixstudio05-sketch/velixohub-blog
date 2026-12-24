> Source: https://velixohub.in/ai-spreadsheet-formulas-explained.html
> How to describe what you need in plain English and get working spreadsheet formulas, plus how to test them.

Learning

# Using AI to Write and Understand Spreadsheet Formulas

**Velixohub Editorial Team**  
Updated December 2026 · 3 min read

You do not need to remember spreadsheet formulas. If you describe your sheet clearly, an AI assistant can write the formula and explain it. The important part is testing it before you trust it.

## Describe your sheet in four parts

1. **The tool:** Excel or Google Sheets, and your Excel version if you know it.
2. **The columns:** what is in each one, and which row the data starts on.
3. **The result:** what you want, and which cell it goes in.
4. **An example:** two or three sample rows with the right answer.

> **Prompt:** "I use Google Sheets. Data starts in row 2. Column A has dates, B has categories, C has amounts. In cell E2, I want the total of column C where B is 'Travel' and the date is in December 2026. Explain each part in simple words."

## The formula you should get

> `=SUMIFS(C2:C100,B2:B100,"Travel",A2:A100,">="&DATE(2026,12,1),A2:A100,"<"&DATE(2027,1,1))`

- `C2:C100` is the column to add up.
- `B2:B100,"Travel"` keeps only Travel rows.
- The two date parts keep dates from December 1 up to, but not including, January 1.

This works in both Excel and Google Sheets. If your data goes past row 100, change the numbers.

## Test it on rows you can check

Type these four rows and work out the answer yourself first:

> Dec 3, 2026, Travel, 120  
> Dec 10, 2026, Office, 45  
> Dec 28, 2026, Travel, 80  
> Jan 2, 2027, Travel, 60

The right answer is 200. If you get 260, the date rule is not working. If you get 245, the category rule is not working. If you get 0, your dates may be stored as text. Test rows like these catch mistakes that are hard to see in a large sheet.

## Useful formulas to ask for

- **Mark late invoices.** Due date in C, paid date in D: `=IF(AND(C2<>"",D2="",C2<TODAY()),"Overdue","OK")`
- **Find repeated entries in column A:** `=COUNTIF(A$2:A$100,A2)>1` shows TRUE for repeats.
- **Profit margin.** Price in B, cost in C: `=(B2-C2)/B2`, then format the cell as a percentage.
- **Avoid an error when a cell is empty:** `=IFERROR(B2/C2,"")` shows a blank instead.

Use IFERROR last, after the formula works. It hides every error, including the ones you need to see.

## What the error messages mean

- **#DIV/0!** You are dividing by zero or by an empty cell.
- **#N/A** A lookup did not find the value. Look for extra spaces or different spelling.
- **#REF!** The formula points to a cell that was deleted.
- **#VALUE!** The formula got the wrong type of data, often text instead of a number.
- **#NAME?** A function name is misspelled, text is missing its quote marks, or your version does not have that function.

> **Prompt:** "This formula gives #N/A in Excel. Formula: [paste]. Column A looks like this: [two sample rows]. List the most likely causes in order and how to check each one."

## When the formula does not work in your version

AI tools often suggest newer functions. XLOOKUP is a common one, and older versions of Excel do not have it. Microsoft lists the details on its [XLOOKUP help page](https://support.microsoft.com/excel/functions/xlookup-function). If you see #NAME?, ask: "Rewrite this without XLOOKUP, using INDEX and MATCH."

In some countries, spreadsheets use a semicolon instead of a comma between the parts of a formula. If a correct formula is rejected, ask for the version with semicolons.

## Understand a formula someone else wrote

> **Prompt:** "Explain this formula step by step for a beginner, from the inside out. Then tell me what could make it give a wrong answer. Formula: [paste]"

## Protect your data and your sheet

- Share column names and made-up sample rows, not real customer or salary data. See [what not to paste into AI tools](https://velixohub.in/what-not-to-paste-into-ai-tools.html).
- Make a copy of the file before you change formulas in many cells.
- For tax, payroll or loan numbers, check the result a second way or ask an accountant.

This guide is for general information only and is not professional advice. Please read our [disclaimer](https://velixohub.in/disclaimer.html).

## Free tools for this guide

[**AI Prompt Builder**Build a clear, structured prompt in seconds.](https://velixohub.in/ai-prompt-builder.html)[**Word Counter**Count words, characters and reading time.](https://velixohub.in/word-counter.html)

## Keep reading

Learning

### [How to Use AI to Learn a New Skill Faster](https://velixohub.in/ai-learn-new-skill-study-plan.html)

A practical method for turning an AI assistant into a study partner and building a realistic learning plan.

2 min read

Learning

### [Using AI to Improve Your Resume and Cover Letter, Honestly](https://velixohub.in/ai-resume-cover-letter-honest-tips.html)

Practical tips for using AI to polish your job application without exaggerating or inventing experience.

2 min read

Customer Support

### [How Small Businesses Can Use AI to Answer Customer Emails Faster](https://velixohub.in/ai-customer-emails-small-business.html)

A simple, safe workflow for using an AI assistant to draft customer email replies without losing your personal touch.

2 min read
