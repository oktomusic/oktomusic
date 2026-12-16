import fs from "node:fs/promises";
import path from "node:path";

import {
  Controller,
  Get,
  Req,
  Res,
  Next,
  Inject,
  Header,
  NotFoundException,
  StreamableFile,
} from "@nestjs/common";
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
} from "@nestjs/swagger";
import type { NextFunction, Request, Response } from "express";

import appConfig, { type AppConfig } from "../config/definitions/app.config";
import viteConfig, { type ViteConfig } from "../config/definitions/vite.config";
import { getAssetTags, type ViteManifest } from "../utils/vite_manifest";
import { getDiscordEmbedJson } from "./discord-embed";
import type { ManifestOptions } from "./manifest";
import { ViewModel, ViewModelOpenSearch } from "./view-model";

const manifestPath = "/manifest.webmanifest";

@Controller()
export class ViewsController {
  constructor(
    @Inject(appConfig.KEY)
    private readonly appConf: AppConfig,
    @Inject(viteConfig.KEY)
    private readonly viteConf: ViteConfig,
  ) {}

  @Get(manifestPath)
  @Header("Cache-Control", "public, max-age=0, s-maxage=0, must-revalidate")
  @Header("Vary", "X-Forwarded-Host, X-Forwarded-Proto")
  @ApiOperation({
    summary: "Get Web App Manifest",
    description:
      "Returns the Web App Manifest for PWA support. Customised based on configuration.",
  })
  @ApiOkResponse({
    description:
      "Manifest JSON used by browsers to install the Oktomusic Progressive Web App.",
  })
  manifest(@Req() req: Request): Partial<ManifestOptions> {
    const isDev = this.appConf.isDev;
    const viteOrigin = this.viteConf.origin;
    const appId = "/";
    const { host, protocol } = req;
    const requestUrl =
      host && (protocol === "http" || protocol === "https")
        ? URL.parse(`${protocol}://${host}`)
        : null;

    const devUrl = (p: string) => {
      return isDev ? `${viteOrigin}/${p}` : p;
    };

    return {
      name: this.appConf.appName,
      short_name: this.appConf.appShortName,
      description: "Your personal music streaming server",
      description_localized: {
        "fr-FR": "Votre serveur de streaming musical personnel",
      },
      categories: ["music", "entertainment"],
      id: appId,
      start_url: "/",
      // Unlike display-mode, getInstalledRelatedApps() detects the installation
      // from a regular tab. Desktop Chromium requires the absolute ID here;
      // the manifest's own ID stays origin-relative for self-hosted instances.
      // https://developer.chrome.com/docs/capabilities/get-installed-related-apps#check-if-your-progressive-web-app-is-already-installed-in-scope
      related_applications: requestUrl
        ? [
            {
              platform: "webapp",
              url: manifestPath,
              id: new URL(appId, requestUrl.origin).href,
            },
          ]
        : undefined,
      display: "standalone",
      display_override: ["window-controls-overlay"],
      background_color: "#000000",
      theme_color: "#000000",
      lang: "en",
      orientation: "natural",
      dir: "ltr",
      scope: "/",
      icons: [
        {
          src: devUrl("pwa-64x64.png"),
          sizes: "64x64",
          type: "image/png",
        },
        {
          src: devUrl("pwa-192x192.png"),
          sizes: "192x192",
          type: "image/png",
        },
        {
          src: devUrl("pwa-512x512.png"),
          sizes: "512x512",
          type: "image/png",
        },
        {
          src: devUrl("maskable-icon-512x512.png"),
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
      shortcuts: [
        {
          name: "Player",
          url: "/player",
        },
        {
          name: "App Info",
          url: "/appinfo",
        },
      ],
      launch_handler: {
        client_mode: "navigate-existing",
      },
    };
  }

  // https://github.com/dewitt/opensearch/blob/master/opensearch-1-1-draft-6.md
  // https://developer.mozilla.org/en-US/docs/Web/XML/Guides/OpenSearch

  @Get("/opensearch.xml")
  @ApiOperation({
    summary: "Get OpenSearch Description",
    description:
      "Returns the OpenSearch Description XML to allow users to add Oktomusic as a search engine in their browser.",
  })
  @ApiProduces("application/opensearchdescription+xml")
  @ApiNotFoundResponse({
    description:
      "OpenSearch is disabled when APP_PUBLIC_URL is not configured.",
  })
  opensearch(@Res() res: Response) {
    if (!this.appConf.publicUrl) {
      return res.sendStatus(404);
    }

    const viewModel = {
      appName: this.appConf.appName,
      appShortName: this.appConf.appShortName,
      baseUrl: this.appConf.publicUrl,
    } as const satisfies ViewModelOpenSearch;

    res.type("application/opensearchdescription+xml");
    res.setHeader("Content-Disposition", "inline");
    res.setHeader(
      "Cache-Control",
      "public, max-age=0, s-maxage=0, must-revalidate",
    );
    return res.render("opensearch", viewModel);
  }

  // https://docs.discord.com/developers/link-previews/component-embeds
  // https://github.com/discord/discord-api-docs/pull/8606

  @Get("/discord-embed.json")
  @ApiOperation({
    summary: "Get Discord Component Embed",
    description:
      "Returns the Discord embed JSON for rich component-based link preview in Discord.",
  })
  @ApiProduces("application/json")
  @ApiNotFoundResponse({
    description:
      "Discord embed is disabled when APP_PUBLIC_URL is not configured.",
  })
  discordEmbed(@Res() res: Response) {
    if (!this.appConf.publicUrl) {
      return res.sendStatus(404);
    }

    return res.json({
      component: getDiscordEmbedJson(
        this.appConf.publicUrl,
        this.appConf.appName,
      ),
    });
  }

  @Get("/robots.txt")
  @Header("Cache-Control", "public, max-age=0, s-maxage=0, must-revalidate")
  @ApiOperation({
    summary: "Get robots.txt",
    description: "Returns the robots.txt file to disallow all web crawlers.",
  })
  @ApiProduces("text/plain")
  @ApiOkResponse({
    description: "Plain-text rules instructing crawlers to avoid every path.",
    schema: {
      type: "string",
      example: "User-agent: *\nDisallow: /\n",
    },
  })
  robots(@Res() res: Response) {
    res.type("text/plain");
    res.send("User-agent: *\nDisallow: /\n");
  }

  @Get("/.well-known/sbom")
  @Header("Cache-Control", "public, max-age=0, s-maxage=0, must-revalidate")
  @ApiOperation({
    summary: "Get the software bill of materials",
    description:
      "Returns backend and frontend production dependencies as a CycloneDX SBOM, when generated at build time.",
  })
  @ApiProduces("application/vnd.cyclonedx+json")
  @ApiOkResponse({
    description: "CycloneDX 1.7 software bill of materials.",
    schema: { $ref: "https://cyclonedx.org/schema/bom-1.7.schema.json" },
  })
  @ApiNotFoundResponse({ description: "The SBOM has not been generated." })
  async sbom(): Promise<StreamableFile> {
    try {
      const file = await fs.readFile(path.join(__dirname, "../sbom.cdx.json"));

      return new StreamableFile(file, {
        type: "application/vnd.cyclonedx+json",
        disposition: 'inline; filename="sbom.cdx.json"',
      });
    } catch (error) {
      if (
        error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT"
      ) {
        throw new NotFoundException("The SBOM has not been generated.");
      }
      throw error;
    }
  }

  // https://ai-catalog.io

  @Get("/.well-known/ai-catalog.json")
  @Header("Cache-Control", "public, max-age=0, s-maxage=0, must-revalidate")
  @ApiOperation({
    summary: "Get AI Catalog",
    description:
      "Returns the application's [AI Catalog](https://ai-catalog.io).",
  })
  @ApiProduces("application/ai-catalog+json")
  @ApiOkResponse({
    description: "AI Catalog",
  })
  @ApiNotFoundResponse({
    description:
      "AI Catalog is disabled when APP_PUBLIC_URL is not configured.",
  })
  async aiCatalog(@Res() res: Response) {
    if (!this.appConf.publicUrl) {
      return res.sendStatus(404);
    }

    res.type("application/ai-catalog+json");
    res.json({
      specVersion: "1.0",
      host: {
        displayName: this.appConf.appName,
        identifier: `did:web:${new URL(this.appConf.publicUrl).host}`,
      },
      entries: [],
    });
  }

  @Get("*")
  @Header("Cache-Control", "public, max-age=0, s-maxage=0, must-revalidate")
  @ApiOperation({
    summary: "Serve SPA",
    description:
      "Serves the Single Page Application with appropriate Open Graph tags. Further routing is handled client-side by react-router.",
  })
  @ApiProduces("text/html")
  @ApiOkResponse({
    description: "HTML entrypoint that bootstraps the Oktomusic SPA.",
  })
  spa(@Req() req: Request, @Res() res: Response, @Next() next: NextFunction) {
    // Hack for GraphQL Playground
    if (req.path.startsWith("/api")) {
      return next();
    }

    const viteManifest = res.locals.viteManifest as ViteManifest | null;
    const assetTags = viteManifest
      ? getAssetTags(viteManifest, "src/main.tsx")
      : undefined;

    const viewModel = {
      appName: this.appConf.appName,
      appShortName: this.appConf.appShortName,
      publicUrl: this.appConf.publicUrl,
      dev: this.appConf.isDev,
      metaTags: [{ property: "og:title", content: this.appConf.appName }],
      assetTags: assetTags,
    } as const satisfies ViewModel;

    res.render("index", viewModel);
  }
}
