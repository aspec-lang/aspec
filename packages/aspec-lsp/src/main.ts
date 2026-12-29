#!/usr/bin/env bun
import { AspecLanguageServer } from "./server";

const server = new AspecLanguageServer();
server.listen();
