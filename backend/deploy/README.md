# Running on AWS Lambda

The same FastAPI app runs on Lambda. AWS's [web adapter](https://github.com/awslabs/aws-lambda-web-adapter) starts uvicorn
with `run.sh` and passes each request on to it, because Lambda can't stream from Python by itself and both Genie and order
tracking stream.

| File | What it does |
| --- | --- |
| `build.py` | makes `build/lambda.zip`: the app and Linux packages. No `.env`, tests or evals |
| `run.sh` | starts uvicorn inside Lambda |
| `template.yaml` | the function, its public address (a function URL) and its settings, for AWS SAM |

## Deploy

You need an AWS account and the [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html),
signed in to it. Run these from `backend/`. The build needs Python 3.14, the version Lambda will run, but not Docker.

```bash
../.venv/Scripts/python -m app.seed        # creates any missing tables
../.venv/Scripts/python -m deploy.build
sam deploy --guided --template-file deploy/template.yaml --capabilities CAPABILITY_IAM
```

SAM asks for the database URL, the AI keys and the web app's address. Pick the AWS region nearest the database, because
most requests make several trips to it. It prints `ApiUrl` at the end: build the web app with that as `VITE_API_URL`.

Don't run `sam build`. It would pack this whole folder, `.env` included.

## What differs from a local run

- **Tracking streams end after 60 seconds** (`TWIGGY_TRACKING_SECONDS`) and the web app connects again. Lambda bills a
  stream until it ends, even when the page was closed.
- **`/api/eval/token` is off** unless `EvalTokensEnabled` is `true`.
- **A model that hit its limit** is remembered by one instance only, so another may try it once before moving on.
- **The keys are environment variables of the function.** Anyone who can view the function in your AWS account can read
  them.
