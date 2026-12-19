/** The exact files the speech model needs, pinned so that what was tested is what gets downloaded. */
export const SOURCE = "https://huggingface.co/FluidInference";

export interface ModelFile {
  /** Repository and version, then the file inside it. */
  repo: string;
  version: string;
  path: string;
  size: number;
  sha256: string;
}

const files = (repo: string, version: string, list: [string, number, string][]): ModelFile[] =>
  list.map(([path, size, sha256]) => ({ repo, version, path, size, sha256 }));

export const MODEL_FILES: ModelFile[] = [
  ...files("parakeet-unified-en-0.6b-coreml", "d32e972dd4315f1dc3f6be28fb2aab0ab3e80358", [
    ["parakeet_unified_decoder.mlmodelc/analytics/coremldata.bin", 243, "9ae70f6559989f88b856b326e59315798f9f0d08207a19fcc2dd3287a30088a5"],
    ["parakeet_unified_decoder.mlmodelc/coremldata.bin", 560, "ce99c4488840fc463d59f8d4d6d2a9e8ceae8138ead51e3c265dde4d2ba4a0e9"],
    ["parakeet_unified_decoder.mlmodelc/model.mil", 13102, "6e60965b89c93943aa2be2d991c2461108145851fde05e1d048223a32d4cb20d"],
    ["parakeet_unified_decoder.mlmodelc/weights/weight.bin", 14429952, "96f990461a5986d5e7309ad1a0f36084fbf0f4b28aec35948f8b8d0dcbf8599e"],
    ["parakeet_unified_encoder_int8.mlmodelc/analytics/coremldata.bin", 243, "57e116a9d5765e39c0cdf754137ab744ddae34d9c6d68a5fdcad6600ae3a7b6b"],
    ["parakeet_unified_encoder_int8.mlmodelc/coremldata.bin", 492, "54f533d30343d5e62b324a0691e4c262a6768b07b6e88e7aa14c617a2baba8a3"],
    ["parakeet_unified_encoder_int8.mlmodelc/model.mil", 1110902, "c1c5d71c6cbf4d35bba08458746bde3640da7b1b444e1229a269393a58222c10"],
    ["parakeet_unified_encoder_int8.mlmodelc/weights/weight.bin", 595051904, "f984b81590a4deae041ae20fbab8981c2d2a5b528b2ac81fae81c432633535c6"],
    ["parakeet_unified_joint_decision_single_step.mlmodelc/analytics/coremldata.bin", 243, "163877ad14af97ec4107cd854fd1c6d336ee5d40ad25a657cc764fb763f452f5"],
    ["parakeet_unified_joint_decision_single_step.mlmodelc/coremldata.bin", 556, "68a081570a48b52ec9379e153bd56748a5408a50be16767601563f231eaeff03"],
    ["parakeet_unified_joint_decision_single_step.mlmodelc/model.mil", 9611, "03c21096090bcd0b71c896c5ae0eb815db31a91c6676f572a7868eee4299abe3"],
    ["parakeet_unified_joint_decision_single_step.mlmodelc/weights/weight.bin", 3446978, "06831afa6d1beb0c0b10350ebf7886bc37638e951d14e738d7e06fbd2a05012f"],
    ["vocab.json", 15088, "e1a7bff4f5df133c0f4ad47b8e43c96f6bf1865d99126a4c4725ef51d0108bec"],
  ]),
  ...files("parakeet-ctc-110m-coreml", "accdafd8cf8a2ff1cabe3c11e54416b405d409aa", [
    ["AudioEncoder.mlmodelc/analytics/coremldata.bin", 243, "8906c823e9bb3bf6b16d9f0308f98cd70573526333ad85dd767dc3f9ae6b25fa"],
    ["AudioEncoder.mlmodelc/coremldata.bin", 505, "a88b002b58193b4c31211754cdfdf220a85f9651dc61caf336ab84400cbc191a"],
    ["AudioEncoder.mlmodelc/metadata.json", 3456, "4f288bfe5cbe867ef1e592cdae33578b2fe59ada69182fc12209879558f985c2"],
    ["AudioEncoder.mlmodelc/model.mil", 1060924, "2f84ef93a69115e55f3b5d8ce695b3c937de1833d4d229620634fae967cd587e"],
    ["AudioEncoder.mlmodelc/weights/weight.bin", 100778304, "af0734b4a5d7465ad9e8bb170f0c53c5e6b91ebb75a9bdf88d3f59ae4ad6aebd"],
    ["MelSpectrogram.mlmodelc/analytics/coremldata.bin", 243, "22f2a8cba1de25c984050566b534a1d8caf22a82f9fe6c1c6f3149a0dd7e8ae3"],
    ["MelSpectrogram.mlmodelc/coremldata.bin", 330, "3a32ec67c76aa0aa2faef518413c311493e89aeb7fa11289fa4b8653ab8a160c"],
    ["MelSpectrogram.mlmodelc/metadata.json", 1962, "5e11d21a65c02bcfc37db43e941978e5d60d59e0efeadfda08e41f33b4f835d3"],
    ["MelSpectrogram.mlmodelc/model.mil", 12584, "0a7cb5693b39667295218bac5c7c09053f6bcd4b32699a83d06ac35d14ac6b79"],
    ["MelSpectrogram.mlmodelc/weights/weight.bin", 567712, "0a89c055bfde9022029d3cc59a23e949385e063974460d8eaec3a7614c3eaaa8"],
    ["config.json", 121, "1fd77c83ea89285c242608d95a7992f146867481adc3938be730a064f3a63305"],
    ["special_tokens_map.json", 279, "af8c98917af6cb493513e5f1f8a35efdc28fa82cac15b2bb5f065d64f8bc904d"],
    ["tokenizer.json", 360106, "9f7c517c0bf644b1b690ab037bab4d4c53aecd38e047e7154d011013ab9160db"],
    ["tokenizer_config.json", 632, "7a29ed0fec88768d8666d65be8dc00ae41a60c4b7758c4df99a912108e62a23a"],
    ["vocab.json", 16086, "319d386eead79aadc80df9c3ecc8340d1a727efb7c02a8847eb940380dd61e1f"],
  ]),
];
