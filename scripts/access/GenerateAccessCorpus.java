/* Synthetic, reproducible semantic fixtures for the Project OS Access reader.
 * Run with Java 21 and the pinned Jackcess 5.0.3 jar. No Office installation or real data.
 */
import com.healthmarketscience.jackcess.*;
import com.healthmarketscience.jackcess.complex.ComplexValueForeignKey;
import com.healthmarketscience.jackcess.util.LinkResolver;
import java.math.BigDecimal;
import java.nio.file.*;
import java.time.LocalDateTime;
import java.util.*;

public final class GenerateAccessCorpus {
  static ColumnBuilder c(String name,DataType type){return new ColumnBuilder(name,type);}
  static void remove(Path p)throws Exception {Files.deleteIfExists(p);}
  public static void main(String[] args)throws Exception {
    if(args.length!=1)throw new IllegalArgumentException("One output directory required");
    Path root=Path.of(args[0]).toAbsolutePath();Files.createDirectories(root);
    Path target=root.resolve("external-target.accdb");remove(target);
    try(Database d=DatabaseBuilder.create(Database.FileFormat.V2010,target.toFile())){
      new TableBuilder("External").addColumn(c("Titre",DataType.TEXT)).toTable(d).addRow("NE PAS IMPORTER : témoin externe fictif");
    }
    for(Database.FileFormat format:List.of(Database.FileFormat.V2000,Database.FileFormat.V2003,Database.FileFormat.V2007,Database.FileFormat.V2010,Database.FileFormat.V2019)){
      Path p=root.resolve(format.name()+format.getFileExtension());remove(p);
      try(Database d=DatabaseBuilder.create(format,p.toFile())){
        d.setDateTimeType(DateTimeType.LOCAL_DATE_TIME);
        Table t=new TableBuilder("Actions").addColumn(c("Titre",DataType.TEXT)).addColumn(c("Début",DataType.SHORT_DATE_TIME))
          .addColumn(c("Note",DataType.MEMO)).addColumn(c("Montant",DataType.MONEY)).addColumn(c("Actif",DataType.BOOLEAN))
          .addColumn(c("Octet",DataType.BYTE)).addColumn(c("Précis",DataType.NUMERIC).setPrecision(28).setScale(8)).toTable(d);
        t.addRow("Été 漢字 😀",LocalDateTime.of(2024,2,29,0,0),"Deux lignes\nFictives",new BigDecimal("1234.5678"),true,(byte)255,new BigDecimal("12345678901234567890.12345678"));
        t.addRow("Note absente",null,null,BigDecimal.ZERO,false,(byte)128,null);
        t.addRow("Troisième action",LocalDateTime.of(2024,3,31,0,0),"Texte fictif",null,false,(byte)0,BigDecimal.ZERO);
        new TableBuilder("Autre table").addColumn(c("Titre",DataType.TEXT)).toTable(d).addRow("Table secondaire");
        d.createLinkedTable("Source externe",target.toString(),"External");
      }
      try(Database d=new DatabaseBuilder(p.toFile()).setReadOnly(true).open()){
        d.setLinkResolver(LinkResolver.UNRESTRICTED);
        if(!d.getTable("Source externe").getNextRow().get("Titre").equals("NE PAS IMPORTER : témoin externe fictif"))throw new AssertionError("External positive control");
      }
    }
    Path p=root.resolve("losses.accdb");remove(p);
    try(Database d=DatabaseBuilder.create(Database.FileFormat.V2019,p.toFile())){
      Table t=new TableBuilder("Pertes").addColumn(c("Titre",DataType.TEXT)).addColumn(c("Texte",DataType.TEXT))
        .addColumn(c("Précis",DataType.NUMERIC).setPrecision(28).setScale(8)).addColumn(c("Grand",DataType.BIG_INT))
        .addColumn(c("Heure",DataType.EXT_DATE_TIME)).addColumn(c("Objet",DataType.OLE))
        .addColumn(new ColumnBuilder("Choix").setMultiValue(DataType.TEXT).setValueList("Rouge","Bleu"))
        .addColumn(new ColumnBuilder("Pièce").setAttachment()).addColumn(c("Lien",DataType.MEMO).setHyperlink(true))
        .addColumn(c("Calcul",DataType.LONG).setCalculatedInfo("1+1")).toTable(d);
      for(String text:new String[]{"","  ","Texte"})t.addRow("Ligne "+(text.isEmpty()?"vide":text.equals("  ")?"espaces":"normale"),text,new BigDecimal("12345678901234567890.12345678"),9007199254740993L,LocalDateTime.of(2024,2,29,0,0,0,100),new byte[1024],Column.AUTO_NUMBER,Column.AUTO_NUMBER,"Externe#https://example.invalid/temoin##",null);
      Row r=t.getNextRow();((ComplexValueForeignKey)r.get("Choix")).addMultiValue("Rouge");
      ((ComplexValueForeignKey)r.get("Pièce")).addAttachment("Fictif".getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }
    Path many=root.resolve("too-many.accdb");remove(many);
    try(Database d=DatabaseBuilder.create(Database.FileFormat.V2010,many.toFile())){
      Table t=new TableBuilder("Trop").addColumn(c("Titre",DataType.TEXT)).toTable(d);
      for(int i=0;i<5001;i++)t.addRow("Ligne "+i);
    }
    Files.write(root.resolve("truncated.accdb"),Arrays.copyOf(Files.readAllBytes(root.resolve("V2010.accdb")),64));
    System.out.println("Corpus synthétique créé ; 5 formats, liens vérifiés par contrôle positif, pertes et 5 001 lignes.");
  }
}
