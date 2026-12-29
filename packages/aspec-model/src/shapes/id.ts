import { AspecModelError } from "@aspec-lang/aspec-utils";

const NAMESPACE_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)*$/;
const IDENTIFIER_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export class ShapeId {
  private readonly $namespace: string;
  private readonly $name: string;
  private readonly $member?: string;

  private constructor(namespace: string, name: string, member?: string) {
    this.$namespace = namespace;
    this.$name = name;
    this.$member = member;
  }

  public get namespace(): string {
    return this.$namespace;
  }

  public get name(): string {
    return this.$name;
  }

  public get member(): string | undefined {
    return this.$member;
  }

  public static validateMember(member: string) {
    if (!IDENTIFIER_REGEX.test(member)) {
      throw new AspecModelError(`Nom de membre invalide : "${member}".`, {
        code: "INVALID_SHAPE_MEMBER",
      });
    }
  }

  /**
   * Crée un ShapeId à partir de ses composants validés.
   */
  public static fromParts(namespace: string, name: string, member?: string): ShapeId {
    if (!NAMESPACE_REGEX.test(namespace)) {
      throw new AspecModelError(`Namespace invalide : "${namespace}".`, {
        code: "INVALID_SHAPE_NAMESPACE",
      });
    }

    if (!IDENTIFIER_REGEX.test(name)) {
      throw new AspecModelError(`Nom de shape invalide : "${name}".`, {
        code: "INVALID_SHAPE_NAME",
      });
    }

    if (member !== undefined && !IDENTIFIER_REGEX.test(member)) {
      throw new AspecModelError(`Nom de membre invalide : "${member}".`, {
        code: "INVALID_SHAPE_MEMBER",
      });
    }

    return new ShapeId(namespace, name, member);
  }

  /**
   * Parse une chaîne au format "namespace#Name" ou "namespace#Name$member".
   */
  /**
   * `ShapeId.from("namespace#Name")`, `ShapeId.from("namespace#Name$member")`
   * ou `ShapeId.from("namespace", "Name")`.
   */
  public static from(qualified: string): ShapeId;
  public static from(namespace: string, name: string): ShapeId;
  public static from(namespaceOrQualified: string, name?: string): ShapeId {
    if (name !== undefined) {
      return ShapeId.fromParts(namespaceOrQualified, name);
    }

    const raw = namespaceOrQualified;
    const hashIndex = raw.indexOf("#");
    if (hashIndex <= 0 || hashIndex === raw.length - 1) {
      throw new AspecModelError(`Format de ShapeId invalide : "${raw}". Attendu "namespace#Name" ou "namespace#Name$member".`, {
        code: "INVALID_SHAPE_ID_FORMAT",
      });
    }

    const namespace = raw.slice(0, hashIndex);
    const rest = raw.slice(hashIndex + 1);
    const dollarIndex = rest.indexOf("$");

    if (dollarIndex === -1) {
      return ShapeId.fromParts(namespace, rest);
    }

    if (dollarIndex === 0 || dollarIndex === rest.length - 1) {
      throw new AspecModelError(`Membre invalide dans le ShapeId : "${raw}".`, {
        code: "INVALID_SHAPE_MEMBER",
      });
    }

    return ShapeId.fromParts(namespace, rest.slice(0, dollarIndex), rest.slice(dollarIndex + 1));
  }

  /**
   * Résout un nom relatif (ex: "User" ou "User$email") ou absolu ("com.example#User")
   * en utilisant un namespace par défaut si nécessaire.
   */
  public static resolve(raw: string, defaultNamespace: string): ShapeId {
    if (raw.includes("#")) {
      return ShapeId.from(raw);
    }

    const dollarIndex = raw.indexOf("$");
    if (dollarIndex === -1) {
      return ShapeId.fromParts(defaultNamespace, raw);
    }

    const name = raw.slice(0, dollarIndex);
    const member = raw.slice(dollarIndex + 1);
    return ShapeId.fromParts(defaultNamespace, name, member);
  }

  public withMember(member: string): ShapeId {
    return ShapeId.fromParts(this.$namespace, this.$name, member);
  }

  public withoutMember(): ShapeId {
    return this.$member !== undefined ? new ShapeId(this.$namespace, this.$name) : this;
  }

  public isMember(): boolean {
    return this.$member !== undefined;
  }

  public equals(other: ShapeId): boolean {
    return this.$namespace === other.$namespace && this.$name === other.$name && this.$member === other.$member;
  }

  public toString(): string {
    const base = `${this.$namespace}#${this.$name}`;
    return this.$member !== undefined ? `${base}$${this.$member}` : base;
  }
}
