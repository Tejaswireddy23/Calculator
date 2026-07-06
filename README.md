# GlassCalc

A modern, responsive calculator built with plain HTML, CSS, and JavaScript. It uses a glassmorphism interface, dark mode by default, keyboard input, history, memory controls, and a scientific mode.

## Features

- Basic arithmetic: addition, subtraction, multiplication, and division
- Percentage, decimals, negative values, parentheses, and constants
- Scientific tools: square root, powers, exponent, factorial, logarithms, trigonometry, pi, Euler's number, and random numbers
- Calculation history stored in local storage
- Memory functions: MC, MR, M+, M-, and MS
- Copy result button
- Dark and light theme switcher
- Responsive layout for desktop, tablet, and mobile
- Keyboard shortcuts and invalid-expression handling
- Button ripple, press, hover, and fade animations

## Project Structure

```text
calculator/
├── index.html
├── style.css
├── script.js
├── assets/
│   ├── icons/
│   └── sounds/
└── README.md
```

## Setup

Open `index.html` directly in a browser, or serve the folder with any static server:

```bash
cd calculator
python -m http.server 8080
```

Then visit `http://localhost:8080`.

## Keyboard Shortcuts

- `0-9`: enter numbers
- `+`, `-`, `*`, `/`: operators
- `.`: decimal point
- `Enter` or `=`: calculate
- `Backspace`: delete
- `Escape`: clear

## Notes

The calculator uses a custom tokenizer and expression evaluator instead of JavaScript `eval`. This keeps expression handling predictable and makes it easier to prevent invalid calculations such as division by zero or mismatched parentheses.
