# Lab 10 Security Scan Results

Run on November 30, 2026 with npm 11.19.0. The scans include production and development dependencies from both lockfiles.

## Backend

```text
$ npm audit --audit-level=high
found 0 vulnerabilities
```

## Client

```text
$ npm audit --prefix client --audit-level=high
found 0 vulnerabilities
```

The GitHub Actions dependency security job runs the same commands and fails on high or critical findings. [CI workflow](../.github/workflows/ci.yml)
