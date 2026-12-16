# How the Titan Score works

The Titan Score rates a protein powder from 0 to 100 using only things that can be checked. Every
component and weight is published, so you can see exactly why a product scored the way it did.

## Components and weights

- **Protein density (35%)**: grams of protein per 100 g of powder. 50 g scores 0 and 90 g or more
  scores full marks. Higher density means less filler per serving.
- **Protein quality (25%)**: the digestibility score of the protein base. Titan uses DIAAS where a
  reference value exists (capped at 1.0) and PDCAAS otherwise. Unknown bases get a neutral 0.6.
- **Low sugar (15%)**: 0 g of sugar per 100 g scores full marks; 10 g or more scores nothing.
- **Third-party certification (25%)**: a certification verified in a programme's public directory
  scores full marks, a certification only claimed on the label scores half, none scores zero.

## Penalty

Products that list free amino acids such as glycine or taurine next to a lower-quality protein
base lose 15 points, because those additions can inflate the protein figure on the label (amino
spiking).

## What the score does not include

Price is not part of the score, because price data is crowd-sourced and only covers part of the
catalogue. Titan reports cost per 25 g of protein separately, so value and quality can be compared
side by side. Taste, mixability and brand reputation are not scored.
