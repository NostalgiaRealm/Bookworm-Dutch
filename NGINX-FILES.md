# Files to copy to the nginx server

Copy these items from the project's `dist/` folder into your nginx website's configured document root:

- `index.html`
- The entire `assets/` folder, including every file and subfolder.

Keep this structure on the server:

```text
<nginx document root>/
├── index.html
└── assets/
    └── all files and subfolders from dist/assets/
```

Copy the contents of `dist/`, not the enclosing `dist` folder. No other project files or folders are needed.
