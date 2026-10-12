/* Project OS — optional Access reader. Java 21, Jackcess 5.0.3 (Apache-2.0).
 * Only private local copies; no SQL, expressions, linked databases or attachments are evaluated.
 */
import com.healthmarketscience.jackcess.*;
import com.healthmarketscience.jackcess.impl.UnsupportedCodecException;
import com.healthmarketscience.jackcess.util.ErrorHandler;
import java.io.*;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.LocalDateTime;
import java.util.*;

public final class ProjectOsAccess {
  static final int MAX_ROWS = 5000, MAX_COLUMNS = 500, MAX_TABLES = 500, MAX_CELL = 1_048_576;
  static final long MAX_OUTPUT = 64L * 1024 * 1024;
  static final String VERSION = "5.0.3";
  static final class Failure extends IOException {
    final String code;
    Failure(String c, String m) { super(m); code=c; }
  }
  static Map<String,Object> obj(Object... parts) {
    Map<String,Object> m=new LinkedHashMap<>();
    for(int i=0;i<parts.length;i+=2)m.put((String)parts[i],parts[i+1]);
    return m;
  }
  // Bounded UTF-8 output. Never expose a prefix of successful data on a failure.
  static final class Json implements AutoCloseable {
    final OutputStream out; long count;
    Json(Path path)throws IOException { out=new BufferedOutputStream(Files.newOutputStream(path,StandardOpenOption.CREATE_NEW)); }
    void raw(String s)throws IOException {
      byte[] b=s.getBytes(StandardCharsets.UTF_8); count+=b.length;
      if(count>MAX_OUTPUT)throw new Failure("LIMIT_EXCEEDED","La sortie Access dépasse 64 Mio.");
      out.write(b);
    }
    void text(String s)throws IOException {
      if(s.length()>MAX_CELL)throw new Failure("LIMIT_EXCEEDED","Une cellule Access dépasse la limite de 1 Mio de caractères.");
      raw("\"");StringBuilder b=new StringBuilder();
      for(int i=0;i<s.length();i++){
        char c=s.charAt(i);
        switch(c){
          case '"':b.append("\\\"");break;case '\\':b.append("\\\\");break;
          case '\n':b.append("\\n");break;case '\r':b.append("\\r");break;case '\t':b.append("\\t");break;
          default: if(c<32 || Character.isSurrogate(c))b.append(String.format(Locale.ROOT,"\\u%04x",(int)c));else b.append(c);
        }
        if(b.length()>4096){raw(b.toString());b.setLength(0);}
      }
      raw(b.toString());raw("\"");
    }
    void value(Object v)throws IOException {
      if(v==null){raw("null");return;}
      if(v instanceof String){text((String)v);return;}
      if(v instanceof Boolean || v instanceof Integer){raw(v.toString());return;}
      if(v instanceof Map<?,?> m){raw("{");boolean first=true;for(var e:m.entrySet()){if(!first)raw(",");first=false;text((String)e.getKey());raw(":");value(e.getValue());}raw("}");return;}
      if(v instanceof Iterable<?> items){raw("[");boolean first=true;for(Object item:items){if(!first)raw(",");first=false;value(item);}raw("]");return;}
      throw new IOException("Invalid internal JSON type");
    }
    public void close()throws IOException {out.close();}
  }
  static Database open(Path source)throws IOException {
    Database db=new DatabaseBuilder(source.toFile()).setReadOnly(true).open();
    db.setLinkResolver((from,path)->{throw new Failure("EXTERNAL_TABLE","Les tables Access liées à une source externe sont refusées.");});
    db.setEvaluateExpressions(false); db.setDateTimeType(DateTimeType.LOCAL_DATE_TIME);db.setErrorHandler(ErrorHandler.DEFAULT);
    return db;
  }
  static boolean supported(Column c){
    if(c.isCalculated() || c.isHyperlink())return false;
    return switch(c.getType()){
      case BOOLEAN,BYTE,INT,LONG,MONEY,FLOAT,DOUBLE,SHORT_DATE_TIME,TEXT,MEMO,GUID,NUMERIC,BIG_INT,EXT_DATE_TIME -> true;
      default -> false;
    };
  }
  static Map<String,Object> column(Column c)throws IOException {
    boolean required=Boolean.TRUE.equals(c.getProperties().getValue(PropertyMap.REQUIRED_PROP));
    Map<String,Object> m=obj("index",c.getColumnIndex(),"name",c.getName(),"dataType",c.getType().name(),"nullable",c.getType()!=DataType.BOOLEAN&&!required,
      "calculated",c.isCalculated(),"hyperlink",c.isHyperlink(),"supported",supported(c));
    if(c.getType()==DataType.NUMERIC || c.getType()==DataType.MONEY){m.put("precision",(int)c.getPrecision());m.put("scale",(int)c.getScale());}
    return m;
  }
  static Object cell(Column c,Object v)throws IOException {
    if(v==null)return null;
    String kind, val;
    switch(c.getType()){
      case BOOLEAN:kind="boolean";val=((Boolean)v)?"true":"false";break;
      case BYTE:kind="integer";val=Integer.toString(Byte.toUnsignedInt((Byte)v));break;
      case INT:case LONG:case BIG_INT:kind="integer";val=v.toString();break;
      case MONEY:case NUMERIC:kind="decimal";val=((BigDecimal)v).toPlainString();break;
      case FLOAT:case DOUBLE:
        if(!Double.isFinite(((Number)v).doubleValue()))throw new Failure("UNSUPPORTED_VALUE","Un nombre Access n’est pas fini.");
        kind="float";val=v.toString();break;
      case SHORT_DATE_TIME:case EXT_DATE_TIME:kind="local-datetime";val=((LocalDateTime)v).toString();break;
      default:kind="text";val=(String)v;
    }
    return obj("kind",kind,"value",val);
  }
  static void read(String operation,Path source,Path output,String tableName,String exclusions)throws IOException {
    if(!Files.isRegularFile(source)||Files.size(source)>10L*1024*1024)throw new Failure("LIMIT_EXCEEDED","La source Access doit être un fichier de 10 Mio au maximum.");
    try(Database db=open(source)){
      List<Object> tables=new ArrayList<>(),diagnostics=new ArrayList<>();
      Set<String> localNames=new LinkedHashSet<>();
      for(TableMetaData m:db.newTableMetaDataIterable()){
        if(m.isSystem())continue;
        if(tables.size()>=MAX_TABLES)throw new Failure("LIMIT_EXCEEDED","La base Access dépasse 500 tables.");
        boolean local=m.getType()==TableMetaData.Type.LOCAL && !m.isLinked();
        String kind=local?"local":m.getType()==TableMetaData.Type.LINKED_ODBC?"linked-odbc":"linked";
        tables.add(obj("name",m.getName(),"kind",kind,"selectable",local));
        if(local)localNames.add(m.getName());
        else diagnostics.add(obj("code","EXTERNAL_TABLE","severity","warning","table",m.getName(),"message","Table externe non lue : « "+m.getName()+" »."));
      }
      try(Json json=new Json(output)){
        json.raw("{\"protocol\":1,\"engineVersion\":\""+VERSION+"\",\"fileFormat\":");json.text(db.getFileFormat().name());
        json.raw(",\"tables\":");json.value(tables);json.raw(",\"diagnostics\":");json.value(diagnostics);
        if(operation.equals("tables")){json.raw(",\"table\":null,\"columns\":[],\"rows\":[]}");return;}
        if(!localNames.contains(tableName))throw new Failure("EXTERNAL_TABLE","La table choisie est absente ou externe : elle ne peut pas être importée.");
        TableMetaData meta=db.getTableMetaData(tableName);
        if(meta==null||meta.isSystem()||meta.isLinked()||meta.getType()!=TableMetaData.Type.LOCAL)throw new Failure("EXTERNAL_TABLE","Table non locale refusée.");
        Table table=db.getTable(tableName);List<? extends Column> columns=table.getColumns();
        if(columns.size()>MAX_COLUMNS)throw new Failure("LIMIT_EXCEEDED","La table Access dépasse 500 colonnes.");
        Set<Integer> excluded=new HashSet<>();
        if(!exclusions.isEmpty())for(String s:exclusions.split(",",-1)){
          if(!s.matches("[0-9]{1,3}"))throw new Failure("PROTOCOL_INVALID","Exclusion de colonne invalide.");
          int i=Integer.parseInt(s);if(i>=columns.size()||!excluded.add(i))throw new Failure("PROTOCOL_INVALID","Exclusion de colonne invalide.");
        }
        List<Object> schema=new ArrayList<>();List<String> selected=new ArrayList<>();
        for(int i=0;i<columns.size();i++){
          Column c=columns.get(i);Map<String,Object> cm=column(c);cm.put("index",i);schema.add(cm);
          if(supported(c)&&!excluded.contains(i))selected.add(c.getName());
        }
        json.raw(",\"table\":");json.text(tableName);json.raw(",\"columns\":");json.value(schema);json.raw(",\"rows\":[");
        Cursor cursor=table.getDefaultCursor();Row row;int n=0;
        while((row=cursor.getNextRow(selected))!=null){
          if(n>=MAX_ROWS)throw new Failure("LIMIT_EXCEEDED","La table Access dépasse 5 000 lignes.");
          if(n>0)json.raw(",");json.raw("{\"index\":"+n+",\"cells\":[");
          for(int i=0;i<columns.size();i++){
            if(i>0)json.raw(",");Column c=columns.get(i);
            json.value(excluded.contains(i)?obj("kind","excluded","value",""):!supported(c)?obj("kind","unsupported","value",""):cell(c,row.get(c.getName())));
          }
          json.raw("]}");n++;
        }
        json.raw("]}");
      }
    }
  }
  static void probe(Path directory,Path output)throws IOException {
    if(Runtime.version().feature()<21)throw new Failure("ENGINE_INCOMPLETE","Java 21 minimum est nécessaire.");
    for(Database.FileFormat format:List.of(Database.FileFormat.V2000,Database.FileFormat.V2010)){
      Path p=directory.resolve("probe"+format.getFileExtension());
      try(Database db=DatabaseBuilder.create(format,p.toFile())){
        Table t=new TableBuilder("Témoin").addColumn(new ColumnBuilder("Texte",DataType.TEXT)).toTable(db);
        t.addRow("Été 漢字");t.addRow((Object)null);t.addRow("");
      }
      try(Database db=open(p)){
        Table t=db.getTable("Témoin");
        if(!"Été 漢字".equals(t.getNextRow().get("Texte")) || t.getNextRow().get("Texte")!=null || !"".equals(t.getNextRow().get("Texte")))throw new IOException("Probe values differ");
      }finally{Files.deleteIfExists(p);}
    }
    try(Json json=new Json(output)){json.value(obj("protocol",1,"engineVersion",VERSION,"javaMajor",Runtime.version().feature(),"probe",true));}
  }
  public static void main(String[] args){
    Path output=null;
    try{
      if(args.length<3)throw new Failure("PROTOCOL_INVALID","Commande Access incomplète.");
      String op=args[0];output=Path.of(args[2]);
      // Set defaults before DatabaseBuilder constructs its system catalog.
      System.setProperty(Database.ENABLE_EXPRESSION_EVALUATION_PROPERTY,"false");
      if(op.equals("probe")&&args.length==3)probe(Path.of(args[1]),output);
      else if(op.equals("tables")&&args.length==3)read(op,Path.of(args[1]),output,null,"");
      else if(op.equals("export-table")&&args.length==5)read(op,Path.of(args[1]),output,args[3],args[4]);
      else throw new Failure("PROTOCOL_INVALID","Commande Access inconnue.");
    }catch(Exception e){
      String code=e instanceof Failure f?f.code:e instanceof UnsupportedCodecException?"ENCRYPTED_UNSUPPORTED":"CORRUPT_SOURCE";
      String message=e instanceof Failure?e.getMessage():e instanceof UnsupportedCodecException?"Cette base Access chiffrée n’est pas prise en charge.":"La base Access est illisible ou corrompue ; aucune donnée n’est importée.";
      if(output!=null)try{Files.deleteIfExists(output);try(Json json=new Json(output)){json.value(obj("protocol",1,"error",obj("code",code,"message",message)));}}catch(IOException ignored){}
      System.err.println(code);System.exit(2);
    }
  }
}
